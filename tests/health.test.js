// Posting rights, presence, error meaning and which route ends broke.

import { test } from "bun:test";
import assert from "node:assert/strict";
import {
    brokenEnds,
    classify,
    isStopped,
    ROUTE_STATUS,
} from "../tgcloud/lib/health.js";
import { stoppedNotice, stopReason } from "../tgcloud/lib/notice.js";
import { isPresent, postVerdict } from "../tgcloud/lib/rights.js";

test("posting rights", () => {
    const admin = (over = {}) => ({ status: "administrator", ...over });
    assert.equal(
        postVerdict("private", admin()),
        undefined,
        "a private chat proves nothing either way",
    );
    assert.deepEqual(
        postVerdict("channel", admin({ can_post_messages: true })),
        { ok: true },
    );
    assert.deepEqual(
        postVerdict("channel", admin({ can_post_messages: false })),
        { ok: false, status: "no_rights" },
        "an admin without the posting right still cannot post",
    );
    assert.deepEqual(
        postVerdict("supergroup", admin()),
        { ok: true },
        "a group admin needs no posting right",
    );
    assert.deepEqual(postVerdict("group", { status: "member" }), { ok: true });
    assert.deepEqual(
        postVerdict(
            "group",
            { status: "member" },
            {
                permissions: { can_send_messages: true },
            },
        ),
        { ok: true },
    );
    assert.deepEqual(
        postVerdict(
            "group",
            { status: "member" },
            {
                permissions: { can_send_messages: false },
            },
        ),
        { ok: false, status: "no_rights" },
    );
    assert.deepEqual(postVerdict("channel", { status: "member" }), {
        ok: false,
        status: "not_admin",
    });
    assert.deepEqual(
        postVerdict("supergroup", {
            status: "restricted",
            can_send_messages: false,
        }),
        {
            ok: false,
            status: "no_rights",
        },
    );
    assert.deepEqual(
        postVerdict("supergroup", {
            status: "restricted",
            can_send_messages: true,
        }),
        {
            ok: true,
        },
    );
    assert.deepEqual(postVerdict("group", { status: "kicked" }), {
        ok: false,
        status: "removed",
    });
    assert.deepEqual(
        postVerdict("group", undefined),
        { ok: false, status: "removed" },
        "no answer is not a yes",
    );
});

test("what an error means", () => {
    const bad = (description, parameters) => ({ description, parameters });

    assert.deepEqual(classify(bad("Bad Request: chat not found")), {
        kind: "permanent",
        status: "gone",
    });
    assert.deepEqual(
        classify(bad("Bad Request: not enough rights to send photos")).kind,
        "transient",
        "one message failed, not the route — checked before the rights rule",
    );
    assert.deepEqual(
        classify(bad("Bad Request: not enough rights to send text messages")),
        { kind: "transient", askChat: true },
        "the group may still take photos",
    );
    assert.equal(
        classify(
            bad("Bad Request: group chat was upgraded", {
                migrate_to_chat_id: -100123,
            }),
        ).kind,
        "migrate",
    );
    assert.deepEqual(
        classify(bad("Too Many Requests: retry after 3", { retry_after: 3 })),
        { kind: "transient", retryAfter: 3 },
        "flood control says how long to wait",
    );
    assert.equal(
        classify(bad("something nobody has seen")).kind,
        "transient",
        "an unknown description never stops a working route",
    );
    assert.equal(classify(undefined).kind, "transient");
    for (const did of ["copied", "forwarded"])
        assert.deepEqual(
            classify(bad(`Bad Request: the message can't be ${did}`)),
            { kind: "transient", askChat: true },
            "the message or the chat: only the chat can say",
        );
});

test("presence", () => {
    for (const status of ["creator", "administrator", "member"])
        assert.equal(isPresent({ status }), true, status);
    assert.equal(isPresent({ status: "restricted", is_member: true }), true);
    assert.equal(isPresent({ status: "restricted", is_member: false }), false);
    assert.equal(isPresent({ status: "left" }), false);
    assert.equal(isPresent({ status: "kicked" }), false);
    assert.equal(isPresent(undefined), false, "no answer is not a yes");
});

test("which ends broke", () => {
    const ok = { facts: { canPost: true, block: null } };
    const absent = (block) => ({ facts: { canPost: false, block } });
    const unpostable = { facts: { canPost: false, block: "not_admin" } };

    assert.deepEqual(brokenEnds(ok, ok), []);
    for (const block of ["removed", "blocked", "gone"])
        assert.deepEqual(brokenEnds(absent(block), ok), ["source"]);
    assert.deepEqual(brokenEnds(ok, unpostable), ["destination"]);

    // Both ends at once: each needs its own repair, and the source is offered
    // first because nothing can be posted while nothing can be read.
    assert.deepEqual(brokenEnds(absent("removed"), unpostable), [
        "source",
        "destination",
    ]);
    assert.deepEqual(brokenEnds(absent("removed"), absent("removed")), [
        "source",
        "destination",
    ]);
    assert.deepEqual(brokenEnds(absent("gone"), absent("blocked")), [
        "source",
        "destination",
    ]);

    // A chat the bot cannot post to is still readable, so as a source it is
    // not the thing to fix.
    assert.deepEqual(brokenEnds(unpostable, ok), []);
    assert.deepEqual(brokenEnds(unpostable, unpostable), ["destination"]);

    assert.deepEqual(brokenEnds(undefined, undefined), []);
    assert.deepEqual(brokenEnds({ facts: null }, { facts: null }), []);
    assert.deepEqual(brokenEnds({}, {}), []);
});

test("the notice an owner gets", () => {
    const names = { 1: "News", 2: "Team <chat>" };
    const notice = (over) =>
        stoppedNotice({
            chatId: 1,
            status: "removed",
            to: [],
            from: [],
            name: (id) => names[id],
            ...over,
        });

    assert.deepEqual(notice({ to: [2] }), {
        text:
            "I was removed from <b>News</b>, so I stopped forwarding " +
            "from there to <b>Team &lt;chat&gt;</b>.\n\n" +
            "Add me back and it starts again.",
        button: "Add me back",
    });
    assert.match(
        notice({ to: [2, 3, 4], from: [2, 3] }).text,
        /from there to <b>3 chats<\/b>, and there from <b>2 chats<\/b>\./,
        "several are counted, not listed",
    );
    for (const status of Object.keys(ROUTE_STATUS))
        if (isStopped(status))
            assert.ok(notice({ status, from: [2] }).button, status);
});

test("why a forward stopped, for the app", () => {
    assert.deepEqual(stopReason("blocked", "Mira <3"), {
        happened: "Mira <3 blocked me.",
        next: "It starts again if they unblock me, or you can choose another chat.",
    });
    for (const status of Object.keys(ROUTE_STATUS))
        if (isStopped(status))
            assert.match(stopReason(status, "News").happened, /News/, status);
});
