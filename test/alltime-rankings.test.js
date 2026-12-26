const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// 実際の集計・ランキング処理を、画面とデータ取得を模擬して読み込む
function loadRankings(seasons, clubData = {
    clubs: [
        { cid: "new", clubShortName: "新クラブ", division: "YKSI" },
        { cid: "other", clubShortName: "別クラブ", division: "KAKSI" },
    ],
    players: [{ pid: "a", cid: "new" }, { pid: "b", cid: "other" }],
}, failed = false, useRealTable = false) {
    let ready;
    const elements = new Map();
    const errors = [];
    const $ = selector => {
        if (typeof selector === "function") { ready = selector; return; }
        if (selector === "<div>") {
            return { text: value => ({ html: () => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") }) };
        }
        if (!elements.has(selector)) { elements.set(selector, {}); }
        const element = elements.get(selector);
        return {
            html(value) { element.html = value; return this; },
            text(value) { element.text = value; return this; },
            hide() { element.hidden = true; return this; },
            on(event, handler) { element[event] = handler; return this; },
            val(value) {
                if (value === undefined) { return element.value; }
                element.value = value;
                return this;
            },
        };
    };
    $.when = (...requests) => ({
        done(callback) {
            if (!failed) { callback(...requests.map(request => [request.data])); }
            return this;
        },
        fail(callback) { if (failed) { callback(); } return this; },
    });
    const context = vm.createContext({
        $,
        MkplConstants: { season2627RequiredSet: 41, season2627Months: 9, season2627StartMonth: 9, allSeasonsRequiredThrow: 100,
            firstDivName: "YKSI", secondDivName: "KAKSI" },
        formatPercentHtml: (value, digits) => `${value.toFixed(digits)}%`,
        getClubMiniIconHtml: cid => `icon:${cid}`,
        console: { error: (...args) => errors.push(args) },
        JsonRepository: {
            fetchPlayerPageJson: () => ({ data: { playerData: seasons } }),
            fetchClubPageJson: () => ({ data: clubData }),
        },
    });
    for (const file of ["script/stats/playerStatsUtil.js", "script/alltime/alltime.js"]) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context);
    }
    if (!useRealTable) {
        vm.runInContext("buildRankingTableHtml = (title, note, rows, columns) => ({ title, note, rows, columns })", context);
    }
    ready();
    return {
        context,
        elements,
        errors,
        select(key) {
            elements.get("#alltime-stat").value = key;
            elements.get("#alltime-stat").change();
            return elements.get("#alltime-ranking").html;
        },
        options: elements.get("#alltime-stat").html,
    };
}

const seasons = [
    { pid: "a", season: "24-25", cid: "old", game: 1, set: 2, throw: 2, qh: 1, fault: 1, finish: 1,
        turn1Opt: 0.1, turn2Opt: 0.2, turn13Opt: 1.3, blake: 1, blakeSum: 10, assist: 1, rcv: 2, rcvQh: 1, o38: 2, o38Qh: 1, o26: 2, o26Qh: 1, opt: 5 },
    { pid: "a", season: "25-26", cid: "new", game: 2, set: 3, throw: 3, qh: 1, fault: 1, finish: 2,
        turn13Opt: 0.4, blake: 2, blakeSum: 20, assist: 2, rcv: 2, rcvQh: 1, o38: 1, o38Qh: 1, o26: 3, o26Qh: 2, opt: 6 },
    { pid: "b", season: "25-26", cid: "other", game: 1, set: 1, throw: 2, qh: 2, fault: 1, finish: 1,
        turn13Opt: 1.5, blake: 1, blakeSum: 8, assist: 1, rcv: 2, rcvQh: 1, o38: 2, o38Qh: 1, o26: 2, o26Qh: 1, opt: 3 },
    { pid: "zero", season: "25-26" },
];

test("全項目を選択でき、シーズン合算値の降順で0の選手を除外する", () => {
    const page = loadRankings(seasons);
    const expected = {
        game: [3, 1], set: [5, 1], throw: [5, 2], qh: [2, 2], fault: [2, 1],
        finish: [3, 1], opt: ["2.00", "1.50"], blakeSum: [30, 8], assist: [3, 1],
        rcvQh: [2, 1], o38Qh: [2, 1], o26Qh: [3, 1],
    };
    assert.equal((page.options.match(/<option /g) || []).length, 12);
    for (const [key, values] of Object.entries(expected)) {
        const table = page.select(key);
        assert.match(page.options, new RegExp(`value="${key}"`));
        assert.equal(table.rows.length, 2, key);
        assert.deepEqual(Array.from(table.rows, row => row.rec.pid), ["a", "b"], key);
        assert.deepEqual(Array.from(table.rows, row => table.columns[2].cell(row.rec)), values, key);
        assert.equal(table.rows[0].rec.cid, "new", key);
        assert.equal(table.rows[1].rank, key === "qh" ? 1 : 2, key);
    }
});

test("合算件数から率、ターン別OPTから合計と平均、ブレーク回数を表示する", () => {
    const page = loadRankings(seasons);
    const values = key => {
        const table = page.select(key);
        return Array.from(table.columns.slice(2), column => column.cell(table.rows[0].rec));
    };
    assert.deepEqual(values("qh"), [2, 5, "40.0%"]);
    assert.deepEqual(values("fault"), [2, 5, "40.0%"]);
    assert.deepEqual(values("rcvQh"), [2, 4, "50.0%"]);
    assert.deepEqual(values("o38Qh"), [2, 3, "66.7%"]);
    assert.deepEqual(values("o26Qh"), [3, 5, "60.0%"]);
    assert.deepEqual(values("opt"), ["2.00", 5, "0.40"]);
    assert.deepEqual(values("blakeSum"), [30, 3]);
    assert.equal(vm.runInContext("alltimePercent(1, 0)", page.context), "-");
    page.context.input = seasons;
    assert.equal(vm.runInContext('getPlayerRecords(input, "all")[0].opt', page.context), 5.6);
});

test("全員が0の項目は空のランキングになる", () => {
    const page = loadRankings([{ pid: "zero", season: "25-26", qh: 0 }]);
    assert.equal(page.select("qh").rows.length, 0);
    assert.equal(page.select("opt").rows.length, 0);
});

test("参加クラブの現所属を優先し、非所属者は最後に出場したクラブに印を付ける", () => {
    const records = [
        { pid: "a", season: "24-25", cid: "old", clubName: "旧クラブ", game: 1, qh: 3 },
        { pid: "b", season: "24-25", cid: "old", clubName: "旧<クラブ>", game: 1, qh: 2 },
        { pid: "b", season: "25-26", cid: "new", clubName: "未出場クラブ", game: 0, qh: 0 },
        { pid: "c", season: "24-25", cid: "old", clubName: "旧クラブ", game: 1, qh: 1 },
    ];
    const clubs = {
        clubs: [
            { cid: "new", clubShortName: "現クラブ", division: "YKSI" },
            { cid: "inactive", clubShortName: "非参加クラブ", division: "" },
            { cid: "CZZ", clubShortName: "非所属", division: "" },
        ],
        players: [{ pid: "a", cid: "CZZ" }, { pid: "a", cid: "new" },
            { pid: "b", cid: "CZZ" }, { pid: "c", cid: "inactive" }],
    };
    const table = loadRankings(records, clubs).select("qh");
    const clubCells = Array.from(table.rows, row => table.columns[1].cell(row.rec));
    assert.match(clubCells[0], /icon:new[\s\S]*cid=new">現クラブ<\/a>/);
    assert.match(clubCells[1], /icon:old[\s\S]*cid=old">旧&lt;クラブ&gt; \*<\/a>/);
    assert.match(clubCells[2], /cid=old">旧クラブ \*<\/a>/);
    assert.equal(table.note, "* 現在非所属の選手は最後に出場したクラブを表示");
});

test("クラブJSONが不正または取得失敗の場合はエラーを表示する", () => {
    for (const [clubData, failed] of [[{}, false], [null, true]]) {
        const page = loadRankings(seasons, clubData, failed);
        assert.match(page.elements.get("#alltime-ranking").text, /取得できませんでした/);
        assert.equal(page.elements.get("#alltime-progress").hidden, true);
    }
});

test("表示対象の選手のクラブを特定できない場合はエラーを表示する", () => {
    const page = loadRankings([{ pid: "unknown", season: "25-26", game: 1, qh: 1 }], { clubs: [], players: [] });
    assert.match(page.elements.get("#alltime-ranking").text, /取得できませんでした/);
    assert.equal(page.errors.length, 1);
});

test("選択項目の説明文を非所属の注記とともに表示する", () => {
    const page = loadRankings(seasons);
    assert.equal(vm.runInContext('ALLTIME_STATS.every(stat => stat.description === "")', page.context), true);
    vm.runInContext('ALLTIME_STATS.find(stat => stat.key === "qh").description = "QH <説明>"', page.context);
    assert.equal(page.select("qh").note, "QH &lt;説明&gt;<br>* 現在非所属の選手は最後に出場したクラブを表示");
    assert.equal(page.select("game").note, "* 現在非所属の選手は最後に出場したクラブを表示");
});

test("各項目の順位とメイン数値にだけ指定クラスを付ける", () => {
    const page = loadRankings(seasons, undefined, false, true);
    const keys = vm.runInContext("ALLTIME_STATS.map(stat => stat.key)", page.context);
    for (const key of keys) {
        const html = page.select(key);
        const row = html.match(/<tr><td[\s\S]*?<\/tr>/)[0];
        const classes = Array.from(row.matchAll(/<td class="([^"]*)">/g), match => match[1]);
        assert.ok(classes.length >= 4, key);
        classes.forEach((value, i) => {
            assert.equal(value.includes("standings-number"), i === 0 || i === 3, `${key}: ${i}`);
            assert.equal(value.includes("has-text-weight-bold"), i === 0 || i === 3, `${key}: ${i}`);
        });
    }
    const statsHtml = vm.runInContext('buildRankingTableHtml("", "", [{ rank: 1, rec: {} }], [{ head: "値", cell: () => 1 }])', page.context);
    assert.doesNotMatch(statsHtml, /standings-number|has-text-weight-bold/);
});
