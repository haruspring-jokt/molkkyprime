const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({});
vm.runInContext(
    fs.readFileSync(path.join(__dirname, "..", "script", "scheduleUtil.js"), "utf8"),
    context
);

test("シーズン開始から終了までの月を年またぎで生成する", () => {
    const months = Array.from(vm.runInContext(
        'buildSeasonMonthOptions("モルック関東プライムリーグ 2026-2027", 9, 9)',
        context
    ));
    assert.deepEqual(months, [
        "2026-09", "2026-10", "2026-11", "2026-12", "2027-01",
        "2027-02", "2027-03", "2027-04", "2027-05"
    ]);
});

test("延期試合は元の月と日本時間での実施月の両方に含める", () => {
    const entries = [
        { gid: "postponed", year: 2027, month: 1, date: "2027/2/6 土 15:00:00" },
        { gid: "boundary", year: 2027, month: 1, date: "2027-01-31T15:30:00Z" },
        { gid: "unscheduled", year: "", month: "", date: "" }
    ];
    context.entries = entries;

    const january = Array.from(vm.runInContext(
        'filterScheduleEntriesByMonth(entries, "2027-01").map(entry => entry.gid)',
        context
    ));
    const february = Array.from(vm.runInContext(
        'filterScheduleEntriesByMonth(entries, "2027-02").map(entry => entry.gid)',
        context
    ));
    const march = Array.from(vm.runInContext(
        'filterScheduleEntriesByMonth(entries, "2027-03").map(entry => entry.gid)',
        context
    ));

    assert.deepEqual(january, ["postponed", "boundary", "unscheduled"]);
    assert.deepEqual(february, ["postponed", "boundary", "unscheduled"]);
    assert.deepEqual(march, ["unscheduled"]);
});

test("曜日を含む日付を読み取り、無効な日付は除外する", () => {
    assert.deepEqual(
        { ...vm.runInContext('getJapanDateParts("2026/9/5 土 15:00:00")', context) },
        { year: 2026, month: 9, day: 5 }
    );
    assert.equal(vm.runInContext('getJapanDateParts("2026/2/30 月 15:00:00")', context), null);
    assert.equal(
        vm.runInContext('getJapanMonthKey(new Date("2027-01-31T15:30:00Z"))', context),
        "2027-02"
    );
});
