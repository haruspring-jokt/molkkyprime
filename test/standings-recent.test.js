const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({});
vm.runInContext(
    fs.readFileSync(path.join(__dirname, "..", "script", "standingsUtil.js"), "utf8"),
    context
);

test("直近5試合を日付降順・時間降順で古い順に並べて勝敗記号を作成する", () => {
    context.games = [
        { hcid: "C01", acid: "C02", hsn: 1, asn: 4, isdone: true, date: "2026-09-05T15:00:00Z", time: "1899-12-30T10:00:00Z" },
        { hcid: "C02", acid: "C03", hsn: 3, asn: 3, isdone: true, date: "2026-09-06T15:00:00Z", time: "1899-12-30T09:00:00Z" },
        { hcid: "C02", acid: "C04", hsn: 4, asn: 1, isdone: true, date: "2026-09-06T15:00:00Z", time: "1899-12-30T10:00:00Z" },
        { hcid: "C05", acid: "C02", hsn: 2, asn: 4, isdone: true, date: "2026-09-07T15:00:00Z", time: "1899-12-30T09:00:00Z" },
        { hcid: "C02", acid: "C06", hsn: 0, asn: 3, isdone: true, date: "2026-09-07T15:00:00Z", time: "1899-12-30T11:00:00Z" },
        { hcid: "C02", acid: "C07", hsn: 2, asn: 2, isdone: false, date: "2026-09-08T15:00:00Z", time: "1899-12-30T12:00:00Z" }
    ];

    const recent = vm.runInContext(
        'buildRecentMatchResult("C02", games)',
        context
    );
    assert.equal(recent, "✅️➖️✅️✅️❌️");
});

test("未完了またはスコア欠損の試合は直近試合から除外する", () => {
    context.games = [
        { hcid: "C01", acid: "C02", hsn: "", asn: "", isdone: true, date: "2026-09-08" },
        { hcid: "C02", acid: "C03", hsn: 4, asn: 1, isdone: false, date: "2026-09-07" },
        { hcid: "C02", acid: "C04", hsn: 2, asn: 2, isdone: true, date: "2026-09-06" }
    ];

    assert.equal(
        vm.runInContext('buildRecentMatchResult("C02", games)', context),
        "➖️"
    );
});
