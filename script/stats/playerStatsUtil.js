const STATS_TH_CLASS = "is-primary is-size-7 has-text-light has-text-center";

// 26-27シーズンの規定セット数と、シーズン開始月（9月）・シーズン月数
const SEASON_2627_REQUIRED_SET = MkplConstants.season2627RequiredSet;
const SEASON_2627_MONTHS = MkplConstants.season2627Months;
const SEASON_2627_START_MONTH = MkplConstants.season2627StartMonth;
const ALL_SEASONS_REQUIRED_THROW = MkplConstants.allSeasonsRequiredThrow;

// シーズン別の規定を判定する
function isQualifiedPlayer(season, rec) {
    switch (season) {
        case "all": return rec.throw >= ALL_SEASONS_REQUIRED_THROW;
        case "23-23": return rec.throw >= 60;
        case "23-24": return rec.throw >= 70;
        case "24-25":
        case "25-26": return rec.set >= 32;
        case "26-27": {
            // 9月開始のシーズンでは、当月を含めて月数を数える
            const now = new Date();
            const elapsedMonths = (now.getFullYear() - 2026) * 12 + (now.getMonth() + 1) - SEASON_2627_START_MONTH;
            const consumed = Math.min(SEASON_2627_MONTHS, Math.max(0, elapsedMonths + 1));
            return rec.set > (SEASON_2627_REQUIRED_SET / SEASON_2627_MONTHS) * consumed;
        }
        default: return rec.set >= 32;
    }
}

/**
 * 選択シーズンの選手記録を返す。通算はpidごとに合算し、クラブ名は最新シーズンのものを使う。
 */
function getPlayerRecords(rows, season) {
    const num = v => Number(v) || 0;
    const base = row => ({
        pid: row.pid, playerName: row.playerName, cid: row.cid, clubName: row.clubName,
        game: num(row.game), set: num(row.set), throw: num(row.throw), qh: num(row.qh), fault: num(row.fault),
        o38: num(row.o38), o38Qh: num(row.o38Qh), o26: num(row.o26), o26Qh: num(row.o26Qh),
        finish: num(row.finish), assist: num(row.assist), blake: num(row.blake), blakeSum: num(row.blakeSum),
        rcv: num(row.rcv), rcvQh: num(row.rcvQh),
        optSum: num(row.opt) * num(row.throw),
        // 小数の加算誤差を避けるため、ターン別OPTは100倍して合算する
        turnOptCents: Array.from({ length: 13 }, (_, i) => Math.round(num(row[`turn${i + 1}Opt`]) * 100))
            .reduce((sum, value) => sum + value, 0),
    });
    let records;
    if (season === "all") {
        const sorted = rows.slice().sort((a, b) => String(b.season).localeCompare(String(a.season), undefined, { numeric: true }));
        const map = new Map();
        sorted.forEach(row => {
            const rec = base(row);
            const acc = map.get(row.pid);
            if (!acc) { map.set(row.pid, rec); return; }
            ["game", "set", "throw", "qh", "fault", "o38", "o38Qh", "o26", "o26Qh",
                "finish", "assist", "blake", "blakeSum", "rcv", "rcvQh", "optSum", "turnOptCents"]
                .forEach(f => acc[f] += rec[f]);
        });
        records = Array.from(map.values());
    } else {
        records = rows.filter(row => row.season === season).map(base);
    }
    records.forEach(r => {
        r.opt = r.throw > 0 ? r.optSum / r.throw : 0;
        r.qualified = isQualifiedPlayer(season, r);
    });
    return records;
}

// 表示する文字列をHTML用にエスケープする
function escapeHtml(text) {
    return $("<div>").text(text == null ? "" : text).html();
}

// 選手・クラブ以外のカラムはis-narrowで内容幅に固定し、選手・クラブが残り幅を吸収する
function buildRankingTableHtml(title, note, rows, columns, options = {}) {
    const head = `<th class="${STATS_TH_CLASS} is-narrow"></th>`
        + columns.map(c => `<th class="${STATS_TH_CLASS}${c.flexible ? "" : " is-narrow"}">${c.head}</th>`).join("");
    const body = rows.length === 0
        ? `<tr><td class="is-size-65" colspan="${columns.length + 1}">該当なし</td></tr>`
        : rows.map(({ rank, rec }) => `<tr><td class="is-size-65 is-narrow has-text-right${options.rankClass ? ` ${options.rankClass}` : ""}">${rank}</td>`
            + columns.map(c => {
                const isPlayerOrClubColumn = c.head === "選手" || c.head === "クラブ";
                const weightClass = isPlayerOrClubColumn ? " has-text-weight-medium" : "";
                return `<td class="is-size-65 ${weightClass} ${c.flexible ? " has-text-left" : " is-narrow has-text-right"}${c.cellClass ? ` ${c.cellClass}` : ""}">${c.cell(rec)}</td>`;
            }).join("")
            + `</tr>`).join("");
    return `
        <h5 class="is-size-5 content">${title}
            ${note ? `<p class="subtitle is-size-65">${note}</p>` : ""}</h5>
        <div class="table-container container is-max-tablet">
            <table class="table is-narrow is-fullwidth">
                <tr class="is-primary">${head}</tr>
                ${body}
            </table>
        </div>`;
}

const playerLink = r => `<a href="../player/?pid=${encodeURIComponent(r.pid)}">${escapeHtml(r.playerName)}</a>`;
const clubLink = r => `
    <div class="is-flex is-align-items-center is-justify-content-flex-start">
        ${getClubMiniIconHtml(r.cid, "../")}
        <a href="../club/?cid=${encodeURIComponent(r.cid)}">${escapeHtml(r.clubName)}</a>
    </div>`;
const PLAYER_BASE_COLUMNS = [
    { head: "選手", flexible: true, cell: playerLink },
    { head: "クラブ", flexible: true, cell: clubLink },
];
