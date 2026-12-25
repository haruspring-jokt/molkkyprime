/**
 * 日程jsonデータを現在月のレコードに絞り込む
 * @param {*} monthEntries 日程データの配列
 * @returns フィルタリングされた日程データの配列
 */
const filterMonthEntries = (monthEntries = []) => {
    if (!Array.isArray(monthEntries)) return [];

    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth() + 1;
    const currentYm = currentYear * 100 + currentMonth;

    const getMonthKey = (year, month) => year * 100 + month;

    const validEntries = monthEntries.filter(entry => {
        const year = Number(entry?.year);
        const month = Number(entry?.month);
        return Number.isFinite(year) && Number.isFinite(month);
    });

    if (validEntries.length === 0) return [];

    const earliestEntry = validEntries.reduce((earliest, entry) => {
        const earliestYm = getMonthKey(Number(earliest.year), Number(earliest.month));
        const entryYm = getMonthKey(Number(entry.year), Number(entry.month));
        return entryYm < earliestYm ? entry : earliest;
    }, validEntries[0]);

    const latestEntry = validEntries.reduce((latest, entry) => {
        const latestYm = getMonthKey(Number(latest.year), Number(latest.month));
        const entryYm = getMonthKey(Number(entry.year), Number(entry.month));
        return entryYm > latestYm ? entry : latest;
    }, validEntries[0]);

    const earliestYm = getMonthKey(Number(earliestEntry.year), Number(earliestEntry.month));
    const latestYm = getMonthKey(Number(latestEntry.year), Number(latestEntry.month));

    const filtered = validEntries.filter(entry => {
        const year = Number(entry?.year);
        const month = Number(entry?.month);
        const isDoneNumber = Number(entry?.isdonenumber);

        const entryYm = getMonthKey(year, month);
        const isCurrentMonth = (year === currentYear && month === currentMonth);
        const isPastAndNotDone = (entryYm < currentYm && isDoneNumber !== 1);
        const isBeforeOpeningMonth = currentYm < earliestYm && entryYm === earliestYm;

        const entryDate = entry?.date ? new Date(entry.date) : null;
        const isWithinCurrentMonth = entryDate && entryDate.getFullYear() === currentYear && entryDate.getMonth() + 1 === currentMonth;

        return isCurrentMonth || isPastAndNotDone || isWithinCurrentMonth || isBeforeOpeningMonth;
    });

    const fallbackEntries = validEntries.filter(entry => {
        const entryYm = getMonthKey(Number(entry.year), Number(entry.month));
        return entryYm === latestYm;
    });

    const resultEntries = filtered.length > 0 ? filtered : fallbackEntries;

    return resultEntries.sort((a, b) => {
        const aHasDate = !!a?.date;
        const bHasDate = !!b?.date;

        if (!aHasDate && bHasDate) return -1;
        if (aHasDate && !bHasDate) return 1;

        if (!aHasDate && !bHasDate) {
            const agid = a?.gid ?? "";
            const bgid = b?.gid ?? "";
            return agid.localeCompare(bgid, undefined, { numeric: true });
        }

        const atime = Date.parse(a.date);
        const btime = Date.parse(b.date);

        if (Number.isNaN(atime) && Number.isNaN(btime)) {
            const agid = a?.gid ?? "";
            const bgid = b?.gid ?? "";
            return agid.localeCompare(bgid, undefined, { numeric: true });
        }
        if (Number.isNaN(atime)) return -1;
        if (Number.isNaN(btime)) return 1;

        if (atime !== btime) return atime - btime;

        const agid = a?.gid ?? "";
        const bgid = b?.gid ?? "";
        return agid.localeCompare(bgid, undefined, { numeric: true });
    });
};

/**
 * シーズン名と開始月からシーズン内の月一覧を作成する
 * @param {string} seasonName シーズン名
 * @param {number} startMonth 開始月
 * @param {number} monthCount シーズンの月数
 * @returns {string[]} YYYY-MM形式の月一覧
 */
function buildSeasonMonthOptions(seasonName, startMonth, monthCount) {
    const seasonYear = String(seasonName).match(/(\d{4})-\d{4}/);
    const firstYear = Number(seasonYear?.[1]);
    const firstMonth = Number(startMonth);
    const count = Number(monthCount);
    if (!Number.isInteger(firstYear) || !Number.isInteger(firstMonth)
        || firstMonth < 1 || firstMonth > 12 || !Number.isInteger(count) || count < 1) {
        return [];
    }

    return Array.from({ length: count }, (_, index) => {
        const monthIndex = firstMonth - 1 + index;
        const year = firstYear + Math.floor(monthIndex / 12);
        const month = monthIndex % 12 + 1;
        return `${year}-${String(month).padStart(2, "0")}`;
    });
}

/**
 * 日時を日本時間基準の年月日として取得する
 * @param {string|Date} value 日時
 * @returns {{year: number, month: number, day: number}|null}
 */
function getJapanDateParts(value) {
    if (!value) {
        return null;
    }

    const dateText = String(value).trim();
    const localDateMatch = dateText.match(
        /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[ T]+(?:[^\d\s]+\s+)?(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
    );
    if (localDateMatch) {
        const year = Number(localDateMatch[1]);
        const month = Number(localDateMatch[2]);
        const day = Number(localDateMatch[3]);
        const checkDate = new Date(Date.UTC(year, month - 1, day));
        if (checkDate.getUTCFullYear() !== year || checkDate.getUTCMonth() + 1 !== month
            || checkDate.getUTCDate() !== day) {
            return null;
        }
        return { year, month, day };
    }

    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
        return null;
    }

    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Tokyo",
        year: "numeric",
        month: "numeric",
        day: "numeric"
    }).formatToParts(date);
    return {
        year: Number(parts.find(part => part.type === "year").value),
        month: Number(parts.find(part => part.type === "month").value),
        day: Number(parts.find(part => part.type === "day").value)
    };
}

/**
 * 年月をYYYY-MM形式にする
 * @param {*} year 年
 * @param {*} month 月
 * @returns {string} YYYY-MM形式の年月。無効な値なら空文字
 */
function getScheduleMonthKey(year, month) {
    const numericYear = Number(year);
    const numericMonth = Number(month);
    if (!Number.isInteger(numericYear) || numericYear < 1
        || !Number.isInteger(numericMonth) || numericMonth < 1 || numericMonth > 12) {
        return "";
    }
    return `${numericYear}-${String(numericMonth).padStart(2, "0")}`;
}

/**
 * 現在日時の日本時間年月をYYYY-MM形式で取得する
 * @param {Date} date 日時
 * @returns {string} YYYY-MM形式の年月
 */
function getJapanMonthKey(date) {
    const parts = getJapanDateParts(date);
    return parts ? getScheduleMonthKey(parts.year, parts.month) : "";
}

/**
 * 元の予定月または実際の日付が選択月にあたる試合を抽出する
 * @param {*} entries 日程データ
 * @param {string} selectedMonth 選択月（YYYY-MM）
 * @returns {Array} 選択月に表示する日程データ
 */
function filterScheduleEntriesByMonth(entries, selectedMonth) {
    if (!Array.isArray(entries)) {
        return [];
    }

    return entries.filter(entry => {
        const originalMonth = getScheduleMonthKey(entry?.year, entry?.month);
        const actualDate = getJapanDateParts(entry?.date);
        const actualMonth = actualDate
            ? getScheduleMonthKey(actualDate.year, actualDate.month)
            : "";
        return originalMonth === selectedMonth || actualMonth === selectedMonth
            || (!originalMonth && !actualMonth);
    });
}

/**
 * 日程テーブルを追加する
 * @param {*} datasJson 
 * @param {*} tableId 日程レコード
 * @param {*} progressId ローディング表示の要素ID
 * @param {*} division リーグの区分 (例: "YKSI")
 */
function appendSchedule(datasJson, tableId, progressId, division) {
    const entries = Array.isArray(datasJson) ? datasJson : [];
    const textSize = "is-size-65";
    const relativeRoot = location.pathname.startsWith("/schedule/") ? "../" : "./";

    const formatClubCell = (cid, clubHtml, tdClass = "") => {
        const clubIcon = getClubMiniIconHtml(cid, relativeRoot);
        return `
            <td class="${textSize} is-narrow has-text-left ${tdClass}">
                <div class="is-flex is-align-items-center is-justify-content-flex-start">
                    ${clubIcon}
                    ${clubHtml}
                </div>
            </td>
        `;
    };

    const rowsHtml = entries.map((game) => {
        const dateParts = getJapanDateParts(game["date"]);
        const gamedate = dateParts
            ? new Date(Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day))
                .toLocaleDateString("ja-JP", { timeZone: "UTC" })
            : "日程調整中";
        const video = game["videourl"] ? ` <a href="${game["videourl"]}" target="_blank"> [動画]</a>` : "";

        const hcnLink = `${relativeRoot}club/?cid=${game["hcid"]}`;
        const acnLink = `${relativeRoot}club/?cid=${game["acid"]}`;

        let hcnTdClass = "";
        let acnTdClass = "";
        let hcn = `<a href="${hcnLink}">${game["hcn"]}</a>`;
        let acn = `<a href="${acnLink}">${game["acn"]}</a>`;

        if (game["hsn"] !== game["asn"]) {
            if (game["hsn"] > game["asn"]) {
                hcn = `<strong>${hcn}</strong>`;
                hcnTdClass = division === "YKSI" ? "has-background-primary-85" : "has-background-success-85";
            } else {
                acn = `<strong>${acn}</strong>`;
                acnTdClass = division === "YKSI" ? "has-background-primary-85" : "has-background-success-85";
            }
        }

        const homeScore = Number(game["hsn"]);
        const awayScore = Number(game["asn"]);
        const hasScores = (game["isdone"] === true || Number(game["isdonenumber"]) === 1)
            && game["hsn"] !== "" && game["hsn"] != null
            && game["asn"] !== "" && game["asn"] != null
            && Number.isFinite(homeScore) && Number.isFinite(awayScore);
        const homeScoreHtml = hasScores && homeScore > awayScore
            ? `<span class="number-font has-text-weight-bold">${game["hsn"]}</span>` : game["hsn"];
        const awayScoreHtml = hasScores && awayScore > homeScore
            ? `<span class="number-font has-text-weight-bold">${game["asn"]}</span>` : game["asn"];

        return `
            <tr class="schedule-row">
                <td class="${textSize} is-narrow has-text-centered">${game["sec"]}</td>
                <td class="${textSize} is-narrow has-text-centered"><a class="has-text-link" href="${relativeRoot}match/?gid=${game["gid"]}">${gamedate}</a>${video}</td>
                ${formatClubCell(game["hcid"], hcn, hcnTdClass)}
                <td class="${textSize} is-narrow has-text-centered"><a class="has-text-link" href="${relativeRoot}match/?gid=${game["gid"]}">${homeScoreHtml} - ${awayScoreHtml}</a></td>
                ${formatClubCell(game["acid"], acn, acnTdClass)}
            </tr>
        `;
    }).join("");

    $(tableId).append(rowsHtml);
    $(progressId).empty();
}
