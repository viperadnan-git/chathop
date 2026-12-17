// The runtime has no btoa and no Buffer, so this encoder is hand-rolled and
// its padding is the part that breaks silently. Checked against Node's.

import { test } from "bun:test";
import assert from "node:assert/strict";
import { base64 } from "../tgcloud/lib/base64.js";

test("matches Node's base64", () => {
    for (const len of [0, 1, 2, 3, 4, 5, 17, 64, 199]) {
        const bytes = Uint8Array.from(
            { length: len },
            (_, i) => (i * 37 + 11) % 256,
        );
        assert.equal(
            base64(bytes),
            Buffer.from(bytes).toString("base64"),
            `base64 of ${len} bytes`,
        );
    }
});
