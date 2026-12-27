const SMALL_TEXT_SIZE = "is-size-7";
const SMALL_TEXT_SIZE_6 = "is-size-6";
const SMALL_TEXT_SIZE_5 = "is-size-5";
const SMALL_TEXT_SIZE_8 = "is-size-8";
const SMALL_TEXT_SIZE_65 = "is-size-65";

/**
 * 順位表を追加するパスの解決
 * @returns 解決後のパス
 */
function getStandingsRelativeRoot() {
    return location.pathname.startsWith("/schedule/") ? "../" : "./";
}

/**
 * 順位表の行に適用するクラスを取得する
 * @param {*} tableId テーブルのID
 * @param {*} ranknum 順位
 * @returns 適用するクラスの配列
 */
function getStandingsRowClasses(tableId, ranknum) {
    const classes = [];

    // TEMP チャレンジリーグ昇格ハイライト
    // シーズンごとにかわる場合はここを変更する
    const isChallengeLeaguePromotionHighlight = String(tableId).includes("kaksi");
    if (isChallengeLeaguePromotionHighlight && ranknum <= 2) {
        classes.push("has-background-info-95");
    }
    if (isChallengeLeaguePromotionHighlight && ranknum === 2) {
        classes.push("has-border-info-40");
    }

    return classes;
}


function syncStandingsExtraColumnVisibility(tableId, datasJson) {
    const table = $(tableId);
    if (!table.length) {
        return;
    }

    const rows = Array.isArray(datasJson) ? datasJson : [];
    const isChallenge = String(tableId).includes("kaksi");
    const hasTiebreak = rows.some(item => Number(item["tiebreak"] ?? 0) !== 0);

    const toggleColumn = (columnName, shouldShow) => {
        table.find(`th[data-standings-column='${columnName}']`)
            .toggleClass("is-hidden", !shouldShow);
        table.find(`td[data-standings-column='${columnName}']`)
            .toggleClass("is-hidden", !shouldShow);
    };

    table.find("th[data-standings-column='pointdiff'], td[data-standings-column='pointdiff']")
        .removeClass("is-hidden");
    toggleColumn("tiebreak", hasTiebreak);
    toggleColumn("fourcount", !isChallenge);
}

/**
 * 試合日時を順位表の直近試合ソート用の数値に変換する。
 * @param {*} game 試合データ
 * @returns {{date: number, time: number}} 日付と時刻
 */
function getStandingsMatchDateTime(game) {
    const dateText = String(game?.date ?? "").trim();
    const dateMatch = dateText.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
    let year = 0;
    let month = 0;
    let day = 0;

    if (dateMatch) {
        year = Number(dateMatch[1]);
        month = Number(dateMatch[2]);
        day = Number(dateMatch[3]);
    } else {
        year = Number(game?.year) || 0;
        month = Number(game?.month) || 0;
        day = 0;
        const parsedDate = new Date(dateText);
        if (!Number.isNaN(parsedDate.getTime())) {
            year = parsedDate.getUTCFullYear();
            month = parsedDate.getUTCMonth() + 1;
            day = parsedDate.getUTCDate();
        }
    }

    let hour = 0;
    let minute = 0;
    let timeMatch = game?.time
        ? String(game.time).match(/[T\s](\d{1,2}):(\d{2})(?::\d{2})?/)
        : null;
    if (!timeMatch) {
        timeMatch = dateText.match(/[T\s](\d{1,2}):(\d{2})(?::\d{2})?/);
    }
    if (timeMatch) {
        hour = Number(timeMatch[1]);
        minute = Number(timeMatch[2]);
    }

    return {
        date: year * 10000 + month * 100 + day,
        time: hour * 60 + minute
    };
}

/**
 * 試合結果JSONからクラブの直近5試合を勝敗記号で作成する。
 * @param {string} cid クラブID
 * @param {*} matchRows 試合結果データ
 * @returns {string} 勝敗記号（古い順から新しい順）
 */
function buildRecentMatchResult(cid, matchRows) {
    if (!cid || !Array.isArray(matchRows)) {
        return "";
    }

    const completedGames = matchRows.filter(game => {
        const isDone = game?.isdone === true || Number(game?.isdonenumber) === 1;
        const hasHomeScore = game?.hsn !== "" && game?.hsn != null;
        const hasAwayScore = game?.asn !== "" && game?.asn != null;
        const homeScore = Number(game?.hsn);
        const awayScore = Number(game?.asn);
        return isDone
            && hasHomeScore
            && hasAwayScore
            && (String(game?.hcid) === String(cid) || String(game?.acid) === String(cid))
            && Number.isFinite(homeScore)
            && Number.isFinite(awayScore);
    }).slice().sort((a, b) => {
        const aDateTime = getStandingsMatchDateTime(a);
        const bDateTime = getStandingsMatchDateTime(b);
        if (aDateTime.date !== bDateTime.date) {
            return bDateTime.date - aDateTime.date;
        }
        return bDateTime.time - aDateTime.time;
    }).slice(0, 5).reverse();

    return completedGames.map(game => {
        const isHome = String(game.hcid) === String(cid);
        const clubScore = Number(isHome ? game.hsn : game.asn);
        const opponentScore = Number(isHome ? game.asn : game.hsn);
        if (clubScore > opponentScore) return "✅️";
        if (clubScore < opponentScore) return "❌️";
        return "➖️";
    }).join("");
}

/**
 * 順位表を追加する
 * @param {*} datasJson 順位表のデータ
 * @param {*} tableId テーブルのID
 * @param {*} progressId ローディング表示の要素ID
 * @param {*} group グループの区分 (例: "A")
 * @param {*} matchRows 試合結果データ
 */
function appendStandings(datasJson, tableId, progressId, group, matchRows = []) {
    if (group != "") {
        datasJson = datasJson.filter(item => {
            return item.group === group;
        });
    }

    const textSize8 = typeof SMALL_TEXT_SIZE !== "undefined" ? SMALL_TEXT_SIZE : "is-size-8";
    const textSize = typeof SMALL_TEXT_SIZE !== "undefined" ? SMALL_TEXT_SIZE : "is-size-7";
    const textSize6 = typeof SMALL_TEXT_SIZE_6 !== "undefined" ? SMALL_TEXT_SIZE_6 : "is-size-6";
    const textSize5 = typeof SMALL_TEXT_SIZE_5 !== "undefined" ? SMALL_TEXT_SIZE_5 : "is-size-5";
    const textSize65 = typeof SMALL_TEXT_SIZE_65 !== "undefined" ? SMALL_TEXT_SIZE_65 : "is-size-65";
    const isChallenge = String(tableId).includes("kaksi");
    const shouldShowTiebreak = (Array.isArray(datasJson) ? datasJson : []).some(item => Number(item["tiebreak"] ?? 0) !== 0);
    const showFourCount = !isChallenge;

    const rowsHtml = (Array.isArray(datasJson) ? datasJson : []).map((rank) => {
        const ranknum = Number(rank["rank"]);
        if (ranknum < 1) { return ""; }

        const clubName = rank["cname"];
        const clubInfo = MkplConstants.clubMapById.get(rank["cid"]) || null;
        const shortClubName = clubInfo && clubInfo.shortName ? clubInfo.shortName : clubName;
        const relativeRoot = getStandingsRelativeRoot();
        const clubIcon = getClubMiniIconHtml(rank["cid"], relativeRoot);
        const clubLink = `${relativeRoot}club/?cid=${rank["cid"]}`;
        const derivedRecent = buildRecentMatchResult(rank["cid"], matchRows);
        const recentCellHtml = `<td class="${textSize8} is-narrow has-text-left" data-standings-column="recent">${derivedRecent || rank["recent"] || ""}</td>`;
        const tiebreakCell = `<td class="${textSize} is-narrow has-text-right standings-number${shouldShowTiebreak ? "" : " is-hidden"}" data-standings-column="tiebreak">${rank["tiebreak"] ?? ""}</td>`;
        const pointDiffCell = `<td class="${textSize8} is-narrow has-text-right standings-number" data-standings-column="pointdiff">${rank["pointdiff"] ?? ""}</td>`;
        const fourCountCell = `<td class="${textSize8} is-narrow has-text-right standings-number${showFourCount ? "" : " is-hidden"}" data-standings-column="fourcount">${rank["fourcount"] ?? ""}</td>`;
        const fullClubNameCell = `
            <td class="${textSize6} is-hidden-mobile">
                <div class="is-flex is-align-items-center has-text-weight-medium">
                    ${clubIcon}
                    <a href="${clubLink}">${clubName}</a>
                </div>
            </td>
        `;
        const shortClubNameCell = `
            <td class="${textSize6} is-hidden-tablet">
                <div class="is-flex is-align-items-center has-text-weight-medium">
                    ${clubIcon}
                    <a href="${clubLink}">${shortClubName}</a>
                </div>
            </td>
        `;
        const rowClasses = getStandingsRowClasses(tableId, ranknum);

        return `
            <tr class="${rowClasses.join(" ")}">
                <td class="${textSize6} is-narrow has-text-right standings-number has-text-weight-bold">${ranknum}</td>
                ${fullClubNameCell}
                ${shortClubNameCell}
                <td class="${textSize5} is-narrow has-text-right has-text-weight-bold standings-number">${rank["winpoint"]}</td>
                <td class="${textSize65} is-narrow has-text-right standings-number has-text-weight-bold">${rank["game"]}</td>
                <td class="${textSize65} is-narrow has-text-right standings-number has-text-weight-bold has-text-success-40">${rank["win"]}</td>
                <td class="${textSize65} is-narrow has-text-right standings-number has-text-weight-bold has-text-danger-40">${rank["lose"]}</td>
                <td class="${textSize65} is-narrow has-text-right standings-number has-text-weight-bold">${rank["draw"]}</td>
                <td class="${textSize65} is-narrow has-text-right has-text-weight-bold standings-number">${rank["setper"] ? rank["setper"].toFixed(2) : ""}</td>
                ${tiebreakCell}
                ${pointDiffCell}
                ${fourCountCell}
                ${recentCellHtml}
            </tr>
        `;
    }).join("");

    $(tableId).append(rowsHtml);
    $(tableId).find("th, td").addClass("px-1");
    syncStandingsExtraColumnVisibility(tableId, datasJson);
    $(progressId).empty();
}
