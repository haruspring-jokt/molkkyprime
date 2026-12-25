const SMALL_TEXT_SIZE = "is-size-7";

// データ取得先スプレッドシートAPIURL
$(function () {
    /**
     * ページ個別
     */
    // 固定リンク設定
    appendConstLinks();
    // 各種データ取得・設定
    fetchData();
});

function appendConstLinks() {
    var addImg = function (url, alt) {
        return `<figure class="image is-16by9">
            <img class="is-rounded" src="${url}" alt="${alt}" />
        </figure>`;
    };
    const detailMsg = "詳細はスプレッドシートへ";
    // 画像
    $('#yksi-card-image').html(addImg(`../past/${MolkkyPrimeConstants.currentYksiCoverUrl}`), "mkpl-yksi-cover");
    $('#kaksi-card-image').html(addImg(`../past/${MolkkyPrimeConstants.currentKaksiCoverUrl}`), "mkpl-kaksi-cover");
    // 順位表
    $('#list').append(`
        <p class="content is-size-7"><a
        href="${MolkkyPrimeConstants.season202627AllDivSheetUrl}"
        target="_blank">${detailMsg}</a></p>
    `);
    // リーグ名
    $('#league-name-yksi').text(MolkkyPrimeConstants.curerntSeasonFirstDivName);
    $('#league-name-kaksi').text(MolkkyPrimeConstants.curerntSeasonSecondDivName);
    // 順位表説明
    $('#mkpl-rank-rules-yksi').html(MolkkyPrimeConstants.rankRulesYksi);
    $('#mkpl-rank-rules-kaksi').html(MolkkyPrimeConstants.rankRulesKaksi);
    // 日程表説明
    $('#top-yksi-schedule-link').html(`
        <p class="content is-size-7"><a
            href="${MolkkyPrimeConstants.season202627YksiSheetUrl}"
            target="_blank">${detailMsg}</a></p>
    `);
    $('#top-kaksi-schedule-link').html(`
        <p class="content is-size-7"><a
            href="${MolkkyPrimeConstants.season202627KaksiSheetUrl}"
            target="_blank">${detailMsg}</a></p>
    `);
}

function fetchData() {
    var url = `https://storage.googleapis.com/molkkyprime-hp/schedulePage.json`;
    var monthData = $.ajax({
        url: 'https://storage.googleapis.com/molkkyprime-hp/topPage.json',
        type: 'GET',
        dataType: 'json',
    });
    $.ajax({
        url: url,
        type: 'GET',
        dataType: 'json',
    }).done(function (datas) {
        var datasStringify = JSON.stringify(datas);
        var datasJson = JSON.parse(datasStringify);

        // 順位表1部
        appendStandings(datasJson['rankYksi'], "#yksi-standings", "#yksi-standings-progress", "");
        // 日程1部
        setupMonthSchedule(datasJson['scheduleYksi'], "yksi", "YKSI", monthData);
        // 順位表2部
        appendStandings(datasJson['rankKaksi'], "#kaksi-standings", "#kaksi-standings-progress", "");
        // 日程2部
        setupMonthSchedule(datasJson['scheduleKaksi'], "kaksi", "KAKSI", monthData);
    });
}

function dateInJapan(value) {
    if (!value) return null;
    // 日付のみ、またはタイムゾーンのない日時は日本時間として扱う。
    const text = String(value);
    const localDate = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?$/);
    const date = localDate
        ? new Date(`${localDate[1]}-${localDate[2].padStart(2, '0')}-${localDate[3].padStart(2, '0')}T00:00:00+09:00`)
        : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

function japanMonth(date) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit'
    }).formatToParts(date);
    return `${parts.find(part => part.type === 'year').value}-${parts.find(part => part.type === 'month').value}`;
}

function originalMonth(game) {
    const year = Number(game.year);
    const month = Number(game.month);
    return year >= 1000 && month >= 1 && month <= 12
        ? `${year}-${String(month).padStart(2, '0')}` : "";
}

function setupMonthSchedule(games, league, division, monthData) {
    const startYear = Number(MolkkyPrimeConstants.curerntSeasonFirstDivName.match(/\d{4}/)[0]);
    const months = Array.from({ length: 9 }, (_, i) => {
        const month = (i + 8) % 12 + 1;
        const year = startYear + (i >= 4 ? 1 : 0);
        return `${year}-${String(month).padStart(2, '0')}`;
    });
    const select = $(`#${league}-month`);
    const previous = $(`#${league}-previous-month`);
    const next = $(`#${league}-next-month`);
    const originalMonths = new Map();
    months.forEach(month => {
        const [year, number] = month.split('-');
        select.append(`<option value="${month}">${year}年${Number(number)}月</option>`);
    });
    const current = japanMonth(new Date());
    select.val(current < months[0] ? months[0] : current > months[8] ? months[8] : current);

    function render() {
        const selected = select.val();
        const index = months.indexOf(selected);
        previous.prop('disabled', index === 0);
        next.prop('disabled', index === months.length - 1);
        $(`#${league}-schedule tr.schedule-row`).remove();
        appendSchedule(games.filter(game => {
            const date = dateInJapan(game.date);
            const original = originalMonth(game);
            const recordedMonths = originalMonths.get(game.gid) || [];
            return original === selected
                || recordedMonths.includes(selected)
                || (date && japanMonth(date) === selected)
                || (!original && !recordedMonths.length && !date);
        }), `#${league}-schedule`, `#${league}-schedule-progress`, division);
    }

    select.on('change', render);
    previous.on('click', () => { select.val(months[months.indexOf(select.val()) - 1]); render(); });
    next.on('click', () => { select.val(months[months.indexOf(select.val()) + 1]); render(); });
    render();
    monthData.done(data => {
        (data[league === 'yksi' ? 'monthYksi' : 'monthKaksi'] || []).forEach(game => {
            const month = originalMonth(game);
            if (game.gid && month) {
                if (!originalMonths.has(game.gid)) originalMonths.set(game.gid, []);
                originalMonths.get(game.gid).push(month);
            }
        });
        render();
    });
}

/**
 * 順位表設定
 * @param {*} datas 
 * @param {*} datasJson 
 * @param {*} tableId 
 * @param {*} progressId 
 */
function appendStandings(datasJson, tableId, progressId, group) {
    // グループが分かれている場合フィルタリング（25-26シーズンはチャレンジのみ）
    if (group != "") {
        datasJson = datasJson.filter(item => {
            return item.group === group;
        });
    }
    datasJson.some(function (rank, i) {
        var ranknum = Number(rank['rank']);
        if (ranknum < 1) { return; }
        var club = rank['cname'];
        if (club.length > 20) {
            // クラブ名が長い場合省略する
            club = '<abbr title="' + rank['club'] + '">' + club.slice(0, 19) + '...' + '</abbr>';
        }
        $(tableId).append(`
            <tr>
            <td class="${SMALL_TEXT_SIZE}" align="right">${ranknum}</td>
            <td class="${SMALL_TEXT_SIZE}"><a href="../club?cid=${rank['cid']}">${club}</a></td>
            <td class="${SMALL_TEXT_SIZE}" align="right">${rank['game']}</td>
            <td class="${SMALL_TEXT_SIZE}" align="right">${rank['winpoint']}</td>
            <td class="${SMALL_TEXT_SIZE}" align="right">${rank['win']}</td>
            <td class="${SMALL_TEXT_SIZE}" align="right">${rank['lose']}</td>
            <td class="${SMALL_TEXT_SIZE}" align="right">${rank['draw']}</td>
            <td class="${SMALL_TEXT_SIZE}" align="right">${(Math.round(rank['setper'] * 100) / 100).toFixed(2)}</td>
            </tr>
        `);
    });
    $(progressId).empty();
}

/**
 * 日程設定
 * @param {*} datas 
 * @param {*} datasJson 
 * @param {*} tableId 
 * @param {*} progressId 
 */
function appendSchedule(datasJson, tableId, progressId, division) {
    datasJson.some(function (game, i) {
        var date = dateInJapan(game['date']);
        var gamedate = date ? date.toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' }) : "";
        var video = (game['videourl'] != "")
            ? ` <a href="${game['videourl']}" target="_blank"> [動画]</a>` : "";
        var hcn = `<a href="../club?cid=${game['hcid']}">${game['hcn']}</a>`;
        var acn = `<a href="../club?cid=${game['acid']}">${game['acn']}</a>`;
        var hcnTdClass = "";
        var acnTdClass = "";
        if (!(game['hsn'] == game['asn'])) {
            if (game['hsn'] > game['asn']) {
                hcn = '<strong>' + hcn + "</strong>";
                hcnTdClass = (division == "YKSI") ? "has-background-primary-80" : "has-background-success-80";
            } else {
                acn = "<strong>" + acn + "</strong>";
                acnTdClass = (division == "YKSI") ? "has-background-primary-80" : "has-background-success-80";
            }
        }

        let group = game["gid"].substr(-2) < 21 ? "A" : "B";

        $(tableId).append(
            `
            <tr class="schedule-row">
            <td class="${SMALL_TEXT_SIZE}" align="right">${game['sec']}</td>
            <td class="${SMALL_TEXT_SIZE}" align="left"><a class="has-text-link" href="../match?gid=${game['gid']}">${gamedate}</a>${video}</td>
            <td class="${SMALL_TEXT_SIZE} ${hcnTdClass}" align="center">${hcn}</td>
            <td class="${SMALL_TEXT_SIZE}" align="center"><a class="has-text-link" href="../match?gid=${game['gid']}">${game['hsn']} - ${game['asn']}</a></td>
            <td class="${SMALL_TEXT_SIZE} ${acnTdClass}" align="center">${acn}</td>
            </tr>
            `
        );
    });
    $(progressId).empty();
}

