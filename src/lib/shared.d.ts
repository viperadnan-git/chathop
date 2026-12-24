// The `$config` and `$status` aliases point at the bot's own JavaScript
// modules, so the config shape is defined once. These declarations give them
// types on the front-end side; the shapes live in ./config-types.
declare module "$config" {
    import type {
        MatchTarget,
        MediaKind,
        Replacement,
        RouteConfig,
        Rule,
    } from "./config-types";

    export const MEDIA_KINDS: readonly MediaKind[];
    export const MATCH_TARGETS: readonly MatchTarget[];
    export function defaultConfig(): RouteConfig;
    export function parseConfig(raw: unknown): RouteConfig;
    export function withDefaults(config: Partial<RouteConfig>): RouteConfig;
    export function pruneConfig(config: RouteConfig): RouteConfig;
    export function hasCaptionTransform(c: RouteConfig): boolean;
    export function isBlankRule(rule: Rule): boolean;
    export function isBlankReplacement(rule: Replacement): boolean;
    export function ruleIssue(rule: Rule): string | null;
    export function configIssue(config: RouteConfig): string | null;
    export function replacementIssue(rule: Replacement): string | null;
}

declare module "$about" {
    export const NAME: string;
    export const REPO: string;
    export const TAGLINE: string;
    export const SHORT: string;
    export const ABOUT: string;
}

declare module "$filters" {
    import type { MediaKind, RouteConfig, Rule } from "./config-types";

    export type Verdict = {
        pass: boolean;
        list?: "allow" | "block";
        rule?: Rule;
        /** The patterns took too long, so the post is skipped. */
        slow?: boolean;
    };
    export type Work = { left: number };
    export function newWork(weight?: number): Work;
    export function weightOf(config: RouteConfig): number;
    export class TooSlow extends Error {}
    export function explain(
        config: RouteConfig,
        msg: unknown,
        work?: Work,
    ): Verdict;
    export function passes(config: RouteConfig, msg: unknown): boolean;
    export function mediaKind(msg: unknown): MediaKind;
}

declare module "$transforms" {
    export type Entity = { type: string; offset: number; length: number };
    export type Content = { text: string; entities: Entity[] };
    export function rewrite(
        caption: unknown,
        input: Content,
        isText: boolean,
        work?: { left: number },
    ): Content;
}

declare module "$status" {
    export const ROUTE_STATUS: Record<string, string>;
    export const ABSENT: string[];
    export function statusLabel(status: string): string;
    export function isStopped(status: string): boolean;
    /** A failure code's `[label, fix]`. */
    export const FAILURES: Record<string, [string, string]>;
    export function stuckReason(
        broken: { end: "source" | "destination"; name: string }[],
        options?: { fix?: string },
    ): string;
}

declare module "$notice" {
    export function stopReason(
        status: string,
        chat: string,
    ): { happened: string; next: string };
}

declare module "$stats" {
    export type Counts = Record<string, number>;
    export type StatsDoc = {
        h?: Record<string, Counts>;
        d?: Record<string, Counts>;
        /** What each unrecognised error said, and the hour it last did. */
        e?: Record<string, number>;
    } | null;
    export type Period = "24h" | "7d" | "30d" | "90d";
    export type Sum = {
        sent: number;
        skipped: number;
        failed: number;
        why: Counts;
    };
    export type Bar = Sum & { at: number };
    export const PERIODS: Record<
        Period,
        { by: "h" | "d"; bars: number; span: number }
    >;
    export function bars(doc: StatsDoc, period: Period, hour: number): Bar[];
    export function total(list: Sum[]): Sum;
    export function reasons(sum: Sum | null): [string, number][];
}
