let alltimeRecords = null;
const ALLTIME_NUMBER_CLASS = "standings-number has-text-weight-bold";

// 件数と対象数から率を表示する
function alltimePercent(count, total) {
    return total > 0 ? formatPercentHtml(count / total * 100, 1) : "-";
}

const ALLTIME_STATS = [
    { key: "game", title: "通算試合出場数", description: "1セット以上出場した試合数", head: "試合", value: r => r.game },
    { key: "set", title: "通算セット出場数", description: "出場セット数の合計", head: "セット", value: r => r.set },
    { key: "throw", title: "通算投数", description: "投てき数の合計", head: "投数", value: r => r.throw },
    {
        key: "qh", title: "通算QH数", description: "QH (Quality Hit) の総数", head: "QH", value: r => r.qh,
        columns: [{ head: "投数", cell: r => r.throw }, { head: "QH率", cell: r => alltimePercent(r.qh, r.throw) }],
    },
    {
        key: "fault", title: "通算フォルト数", description: "フォルト（0点の投てき結果）の総数", head: "フォルト数", value: r => r.fault,
        columns: [{ head: "投数", cell: r => r.throw }, { head: "フォルト率", cell: r => alltimePercent(r.fault, r.throw) }],
    },
    { key: "finish", title: "通算フィニッシュ数", description: "50点になる投てきを決めた総数", head: "フィニッシュ数", value: r => r.finish },
    {
        key: "opt", title: "通算OPT", description: "独自指標OPT (On Plus Throwing) の総計", head: "OPT合計", value: r => r.turnOptCents,
        format: value => (value / 100).toFixed(1),
        columns: [
            { head: "投数", cell: r => r.throw },
            { head: "平均OPT", cell: r => r.throw > 0 ? (r.turnOptCents / 100 / r.throw).toFixed(2) : "-" },
        ],
    },
    {
        key: "blakeSum", title: "通算ブレーク点数", description: "先攻1投目の合計点数", head: "点数", value: r => r.blakeSum,
        columns: [{ head: "回数", cell: r => r.blake }],
    },
    { key: "assist", title: "通算アシスト数", description: "フィニッシュ直前にQH投てきを決めた回数", head: "アシスト", value: r => r.assist },
    {
        key: "rcvQh", title: "通算リカバーQH数", description: "1つ以上フォルトカウントがある場合のQHの総数", head: "QH", value: r => r.rcvQh,
        columns: [{ head: "投数", cell: r => r.rcv }, { head: "QH率", cell: r => alltimePercent(r.rcvQh, r.rcv) }],
    },
    {
        key: "o38Qh", title: "通算38点以上時QH数", description: "自チームが38点以上のときのQHの総数", head: "QH", value: r => r.o38Qh,
        columns: [{ head: "投数", cell: r => r.o38 }, { head: "QH率", cell: r => alltimePercent(r.o38Qh, r.o38) }],
    },
    {
        key: "o26Qh", title: "通算26点以上時QH数", description: "自チームが26点以上のときのQHの総数", head: "QH", value: r => r.o26Qh,
        columns: [{ head: "投数", cell: r => r.o26 }, { head: "QH率", cell: r => alltimePercent(r.o26Qh, r.o26) }],
    },
];

$(function () {
    $("#alltime-stat").html(ALLTIME_STATS.map(stat => `<option value="${stat.key}">${stat.title}</option>`).join(""))
        .val("game").on("change", renderAlltimeRanking);
    $.when(JsonRepository.fetchPlayerPageJson(), JsonRepository.fetchClubPageJson())
        .done(function (playerResult, clubResult) {
            const datas = playerResult[0];
            const clubData = clubResult[0];
            if (!datas || !Array.isArray(datas.playerData) || !clubData
                || !Array.isArray(clubData.clubs) || !Array.isArray(clubData.players)) {
                showAlltimeError();
                return;
            }
            alltimeRecords = getAlltimeRecords(datas.playerData, clubData.clubs, clubData.players);
            if (!alltimeRecords) {
                showAlltimeError();
                return;
            }
            $("#alltime-progress").hide();
            renderAlltimeRanking();
        }).fail(showAlltimeError);
});

// 現所属と最後に出場したクラブを選手ごとの通算記録に反映する
function getAlltimeRecords(seasons, clubs, players) {
    const activeClubs = new Map(clubs.filter(club =>
        club.division === MkplConstants.firstDivName || club.division === MkplConstants.secondDivName
    ).map(club => [club.cid, club]));
    const currentClubs = new Map(players.filter(player => activeClubs.has(player.cid))
        .map(player => [player.pid, activeClubs.get(player.cid)]));
    const lastPlayed = new Map();
    seasons.slice().sort((a, b) => String(b.season).localeCompare(String(a.season), undefined, { numeric: true }))
        .filter(row => Number(row.game) > 0)
        .forEach(row => {
            if (!lastPlayed.has(row.pid)) { lastPlayed.set(row.pid, row); }
        });

    const records = getPlayerRecords(seasons, "all");
    for (const record of records) {
        const current = currentClubs.get(record.pid);
        const last = lastPlayed.get(record.pid);
        if (current) {
            if (!current.clubShortName) {
                console.error("現所属クラブの名前を取得できません:", record.pid);
                return null;
            }
            record.cid = current.cid;
            record.clubName = current.clubShortName;
            record.isFormerClub = false;
        } else if (last) {
            if (!last.cid || !last.clubName) {
                console.error("最後に出場したクラブを特定できません:", record.pid);
                return null;
            }
            record.cid = last.cid;
            record.clubName = last.clubName;
            record.isFormerClub = true;
        } else if (ALLTIME_STATS.some(stat => stat.value(record) !== 0)) {
            console.error("最後に出場したクラブを特定できません:", record.pid);
            return null;
        }
    }
    return records;
}

// 取得に失敗した場合は読み込み表示を消し、エラーを表示する
function showAlltimeError() {
    $("#alltime-progress").hide();
    $("#alltime-ranking").text("通算記録を取得できませんでした。時間をおいて再度お試しください。");
}

// 選択された項目の通算ランキングを表示する
function renderAlltimeRanking() {
    if (!alltimeRecords) { return; }
    const stat = ALLTIME_STATS.find(item => item.key === $("#alltime-stat").val());
    if (!stat) {
        $("#alltime-ranking").text("選択されたスタッツ項目は表示できません。");
        return;
    }
    const sorted = alltimeRecords.filter(r => stat.value(r) !== 0)
        .sort((a, b) => stat.value(b) - stat.value(a));
    let rank = 0;
    const rows = sorted.map((rec, i) => {
        if (i === 0 || stat.value(rec) !== stat.value(sorted[i - 1])) { rank = i + 1; }
        return { rank, rec };
    });
    const columns = [
        PLAYER_BASE_COLUMNS[0],
        { ...PLAYER_BASE_COLUMNS[1], cell: r => clubLink({ ...r, clubName: r.clubName + (r.isFormerClub ? " *" : "") }) },
        { head: stat.head, cellClass: ALLTIME_NUMBER_CLASS, cell: r => stat.format ? stat.format(stat.value(r)) : stat.value(r) },
        ...(stat.columns || []),
    ];
    const note = [stat.description, "* 現在非所属の選手は最後に出場したクラブを表示"]
        .filter(Boolean).map(escapeHtml).join("<br>");
    $("#alltime-ranking").html(buildRankingTableHtml(stat.title, note, rows, columns, { rankClass: ALLTIME_NUMBER_CLASS }));
}