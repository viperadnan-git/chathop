import { EndpointError } from "sdk";
import {
    caller,
    ownedRoute,
    refusal,
    routeFor,
    versionOf,
} from "../lib/endpoint.js";
import {
    configIssue,
    parseConfig,
    replacementIssue,
    ruleIssue,
} from "../lib/shared/config.js";
import { brokenEnds, isStopped, stuckReason } from "../lib/shared/health.js";
import { CAPTION_LIMIT } from "../lib/shared/transforms.js";
import * as store from "../lib/store.js";

function refuse(config) {
    const bad = (issue) => {
        if (issue) throw new EndpointError(issue, { code: "BAD_PATTERN" });
    };

    bad(configIssue(config));

    for (const rule of [
        ...config.filters.whitelist,
        ...config.filters.blacklist,
    ]) {
        bad(ruleIssue(rule));
    }
    for (const rule of config.caption.replace) bad(replacementIssue(rule));
    for (const text of [config.caption.prepend, config.caption.append]) {
        // Longer could never be sent whole anyway.
        if (text && text.length > CAPTION_LIMIT)
            bad(
                `That text is too long. Use ${CAPTION_LIMIT} characters or fewer.`,
            );
    }
}

export default async function (input, ctx) {
    const user = await caller(ctx);
    const route = await ownedRoute(user.id, input.id);
    // The whole config is written, so one loaded before another edit would
    // undo that edit.
    const version = versionOf(input.version, route);

    const patch = {};

    if (input.config !== undefined) {
        const config = parseConfig(input.config);
        refuse(config);
        patch.config = config;
    }

    // A stop reason is the server's to write, never the client's.
    if (input.status === "active" || input.status === "paused")
        patch.status = input.status;

    // Switching a stopped route back on claims it is fixed, so check the last
    // known facts before believing it. A paused route was never broken.
    if (patch.status === "active" && isStopped(route.status)) {
        const ends = await store.endsOf(route);
        const broken = brokenEnds(ends.source, ends.dest).map((end) => ({
            end,
            name: ends.name(
                end === "source" ? route.sourceChatId : route.destChatId,
            ),
        }));
        // What is known, not what is true now: nothing tells the bot when a
        // group's own permissions change, so Refresh is the way out.
        if (broken.length)
            throw new EndpointError(
                stuckReason(broken, {
                    fix: "Give me access there, or refresh to check again.",
                }),
                { code: "STILL_BROKEN" },
            );
    }

    if (Object.keys(patch).length === 0) {
        throw new EndpointError("Nothing to save.", { code: "EMPTY_PATCH" });
    }

    // Checked again by the write itself: another save may have landed since.
    if (!(await store.updateRoute(route.id, patch, version)))
        throw refusal({ code: "CONFLICT" });
    return { route: await routeFor(user.id, route.id) };
}
