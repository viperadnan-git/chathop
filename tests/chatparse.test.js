// Chat references people type. The runtime has no URL global, so the
// parser must not need one.

import { afterAll, beforeAll, test } from "bun:test";
import assert from "node:assert/strict";
import { parseChatRef } from "../tgcloud/lib/chatparse.js";

const saved = globalThis.URL;
beforeAll(() => {
    globalThis.URL = undefined;
});
afterAll(() => {
    globalThis.URL = saved;
});

test("ids, usernames and links", () => {
    const ref = (input) => {
        const r = parseChatRef(input);
        return r.ok ? r.ref : r.error;
    };
    const id = (n) => ({ kind: "id", id: n });
    const user = (u) => ({ kind: "username", username: u });
    assert.deepEqual(ref("-1001297035726"), id(-1001297035726));
    assert.deepEqual(ref("-123456789"), id(-123456789));
    assert.deepEqual(ref("@MirrorUI"), user("MirrorUI"));
    assert.deepEqual(ref("MirrorUI"), user("MirrorUI"));
    for (const link of [
        "t.me/MirrorUI",
        "https://t.me/MirrorUI",
        "http://www.t.me/MirrorUI/",
        "telegram.me/MirrorUI",
        "t.me/MirrorUI/42",
        "t.me/MirrorUI?start=x",
        "t.me/s/MirrorUI",
    ]) {
        assert.deepEqual(ref(link), user("MirrorUI"), link);
    }
    assert.deepEqual(ref("https://t.me/c/1297035726/5"), id(-1001297035726));
    assert.deepEqual(ref("t.me/c/1297035726/12/345"), id(-1001297035726));
    assert.deepEqual(
        ref("tg://privatepost?channel=1297035726&post=5"),
        id(-1001297035726),
    );
    assert.deepEqual(ref("\u2212123456789"), id(-123456789));
    assert.deepEqual(ref("\u200e-1001297035726"), id(-1001297035726));
    assert.equal(ref("0"), "0 is not a chat id");
    for (const link of [
        "mirrorui.t.me",
        "https://mirrorui.t.me/42",
        "t.me/boost/mirrorui",
        "tg://resolve?domain=mirrorui",
    ]) {
        assert.deepEqual(ref(link), user("mirrorui"), link);
    }
    for (const link of [
        "t.me",
        "t.me/addstickers/Pack",
        "t.me/share/url?url=x",
        "t.me/proxy?server=x",
        "t.me/addlist/abc",
        "tg://settings",
    ]) {
        assert.equal(ref(link), "That link does not point to a chat", link);
    }
    assert.match(ref("t.me/+abcdef"), /Invite links/);
    assert.match(ref("t.me/joinchat/abc"), /Invite links/);
    assert.equal(
        ref("example.com/MirrorUI"),
        "Enter a chat id, @username or t.me link",
    );
    assert.equal(ref("t.me/"), "That link does not point to a chat");
    assert.equal(ref("t.me/c/abc/1"), "That link does not contain a chat id");
    assert.equal(ref("!!"), "Enter a chat id, @username or t.me link");
});
