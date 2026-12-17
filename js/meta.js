// 遊戲外圍系統：每日簽到、VIP 等級、通行證、商城、救濟金
// 商城、黃金通行證只能用真錢（新台幣）買，VIP 看累積儲值；遊戲幣只用來射魚
// 金流還沒串接：Meta.payment 設成付款函式之前，按購買只會顯示「尚未開放」
// 串接方式：Meta.payment = (product) => Promise，付款成功 resolve 後會呼叫 Meta.grant(product) 發貨
// 注意：真正上線時，發貨和玩家餘額必須由自己的伺服器確認，不能只靠瀏覽器
const Meta = {
    KEY: 'fishMeta',
    data: null,
    game: null,
    lastBet: 0,
    tab: null,

    SIGN: [200, 300, 500, 800, 1000, 1500, 3000],
    VIP: [0, 30, 300, 1000, 3000, 10000, 30000, 100000, 300000],   // 累積儲值（新台幣）
    PASS_LEVELS: 30,
    PASS_XP: 800,
    PASS_NTD: 290,
    RELIEF: 1000,
    CARDS: {
        doubleScore: { name: '雙倍卡', icon: 'ic_double' },
        luckyShot: { name: '幸運卡', icon: 'ic_lucky' },
        rapidFire: { name: '連發卡', icon: 'ic_rapid' }
    },
    payment: null,
    // 儲值金幣（新台幣）
    TOPUP: [
        { id: 'c30', ntd: 30, coins: 3000, tag: '首儲雙倍' },
        { id: 'c150', ntd: 150, coins: 16000 },
        { id: 'c300', ntd: 300, coins: 33000, tag: '熱門' },
        { id: 'c990', ntd: 990, coins: 115000 },
        { id: 'c3290', ntd: 3290, coins: 400000, tag: '最划算' }
    ],
    // 禮包（新台幣）
    PACKS: [
        { id: 'first', name: '首儲禮包', ntd: 30, desc: '5,000 金幣＋道具卡各 3 張', icon: 'meta/day_big', give: { coins: 5000, combo: 3 }, once: true, tag: '限購 1 次' },
        { id: 'daily', name: '每日特惠', ntd: 60, desc: '12,000 金幣＋雙倍卡 ×3', icon: 'meta/day', give: { coins: 12000, card: 'doubleScore', n: 3 }, daily: true, tag: '每天 1 次' },
        { id: 'cards', name: '豪華道具包', ntd: 90, desc: '三種道具卡各 10 張', icon: 'art/ic_lucky', give: { combo: 10 } },
        { id: 'bag', name: '幸運福袋', ntd: 60, desc: '隨機 3,000 ~ 100,000 金幣', icon: 'meta/luckybag', give: { bag: true } }
    ],

    // ---------- 存檔 ----------
    load() {
        let d = {};
        try { d = JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch (e) { d = {}; }
        this.data = Object.assign({
            coins: null, lastSign: '', streak: 0, topup: 0, vipGift: '', bought: {},
            passXp: 0, passPremium: false, passFree: [], passPrem: [],
            cards: { doubleScore: 0, luckyShot: 0, rapidFire: 0 },
            relief: ''
        }, d);
    },

    save() {
        if (!this.data) return;
        if (this.game) this.data.coins = Math.floor(this.game.coins);
        try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) { /* 瀏覽器不給存就算了 */ }
    },

    today(offset = 0) {
        const d = new Date(Date.now() + offset * 86400000);
        return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    },

    // 測試模式：還沒串金流前，所有購買都走「測試付款」，不收錢、直接發貨
    // 串好真的金流後，把 Meta.payment 換成真的付款函式，測試模式就會自動關掉
    isPayTest() {
        return !this.livePayment;
    },
    livePayment: false,

    testPayment(product) {
        return new Promise(resolve => {
            this.notice('測試付款', `「${product.name || this.describeTopup(product)}」${this.ntd(product.ntd)}<br>這是測試模式，不會真的扣款。`, [
                { text: '確認付款（測試）', cls: 'gold', onClick: () => resolve(true) },
                { text: '取消', cls: 'purple', onClick: () => resolve(false) }
            ]);
        });
    },

    start(game) {
        if (this.game) return;
        if (!this.payment && this.isPayTest()) this.payment = (p) => this.testPayment(p);
        this.game = game;
        this.load();
        if (typeof this.data.coins === 'number' && this.data.coins >= 0) game.coins = this.data.coins;
        this.lastBet = game.totalBetAmount || 0;
        this.buildUI();
        this.refresh();
        setInterval(() => this.tick(), 1000);
        this.spendBase = this.lastBet;
        setInterval(() => this.showSpend(), 450);
        window.addEventListener('beforeunload', () => this.save());
        if (this.canSign()) setTimeout(() => this.open('sign'), 900);
    },

    tick() {
        const game = this.game;
        const bet = game.totalBetAmount || 0;
        const delta = bet - this.lastBet;
        this.lastBet = bet;
        if (delta > 0) {
            const passBefore = this.passLevel();
            this.data.passXp += delta;
            if (this.passLevel() > passBefore) this.toast(`通行證升到 ${this.passLevel()} 級，有獎勵可以領！`);
        }
        // 救濟金：金幣低於最低押注，每天一次
        const minBet = GAME_CONFIG?.BET_SYSTEM?.MIN_BET || 1;
        if (game.coins < minBet && this.data.relief !== this.today() && game.gameState === 'playing') {
            this.data.relief = this.today();
            this.give({ coins: this.RELIEF }, '今日救濟金');
        }
        this.save();
        this.refresh();
    },

    // 射擊花掉的錢：在餘額旁邊跳出紅色 -N，讓人感覺到錢在流出去
    showSpend() {
        const bet = this.game.totalBetAmount || 0;
        if (bet < this.spendBase) this.spendBase = bet;
        const spent = bet - this.spendBase;
        this.spendBase = bet;
        if (spent <= 0) return;
        const plate = document.getElementById('coinsValue')?.parentElement;
        if (!plate) return;
        const tag = document.createElement('span');
        tag.className = 'spend-float';
        tag.textContent = `-${Utils.formatNumber(spent)}`;
        plate.appendChild(tag);
        plate.classList.remove('spending');
        void plate.offsetWidth;
        plate.classList.add('spending');
        setTimeout(() => tag.remove(), 900);
    },

    // ---------- 規則 ----------
    vipLevel() {
        let lv = 0;
        this.VIP.forEach((need, i) => { if (this.data.topup >= need) lv = i; });
        return lv;
    },
    vipSignBonus(lv = this.vipLevel()) { return lv * 10; },          // 簽到加成 %
    vipGiftAmount(lv = this.vipLevel()) { return lv * 300; },        // 每日禮包
    vipTopupBonus(lv = this.vipLevel()) { return Math.min(16, lv * 2); }, // 儲值加贈 %

    passLevel() { return Math.min(this.PASS_LEVELS, Math.floor(this.data.passXp / this.PASS_XP)); },
    passReward(lv, premium) {
        if (premium) {
            if (lv === this.PASS_LEVELS) return { coins: 20000 };
            if (lv % 3 === 0) return { card: ['doubleScore', 'luckyShot', 'rapidFire'][(lv / 3) % 3], n: 5 };
            return { coins: 300 + lv * 60 };
        }
        if (lv % 5 === 0) return { card: ['rapidFire', 'doubleScore', 'luckyShot'][(lv / 5) % 3], n: 3 };
        return { coins: 100 + lv * 20 };
    },
    passClaimable() {
        const lv = this.passLevel();
        let n = 0;
        for (let i = 1; i <= lv; i++) {
            if (!this.data.passFree.includes(i)) n++;
            if (this.data.passPremium && !this.data.passPrem.includes(i)) n++;
        }
        return n;
    },

    canSign() { return this.data.lastSign !== this.today(); },
    signIndex() {
        // 昨天有簽就接著算，斷簽從第 1 天重來
        const streak = this.data.lastSign === this.today(-1) || this.data.lastSign === this.today() ? this.data.streak : 0;
        return this.canSign() ? streak % 7 : (streak - 1) % 7;
    },

    ntd(n) { return `NT$ ${Utils.formatNumber(n)}`; },
    soldOut(p) {
        const b = this.data.bought[p.id];
        if (p.once) return !!b;
        if (p.daily) return b === this.today();
        return false;
    },

    cards(name) { return this.data?.cards?.[name] || 0; },
    useCard(name) {
        if (!this.data || !this.cards(name)) return false;
        this.data.cards[name]--;
        this.save();
        return true;
    },

    // ---------- 給獎勵 ----------
    describe(r) {
        if (r.coins) return `${Utils.formatNumber(r.coins)} 金幣`;
        if (r.card) return `${this.CARDS[r.card].name} ×${r.n}`;
        return '';
    },
    give(r, title) {
        if (r.coins) {
            this.game.coins += r.coins;
            if (typeof FX !== 'undefined') FX.coinRain(Math.min(40, 10 + Math.floor(r.coins / 200)));
        }
        if (r.card) this.data.cards[r.card] = (this.data.cards[r.card] || 0) + r.n;
        this.save();
        this.celebrate(this.describe(r), title);
        this.game.updateUI();
        this.refresh();
    },

    celebrate(text, title = '恭喜獲得') {
        const box = document.getElementById('metaReward');
        box.querySelector('.mr-sub').textContent = title;
        box.querySelector('.mr-amount').textContent = text;
        box.classList.remove('hidden', 'show');
        void box.offsetWidth;
        box.classList.add('show');
        SFX.play('bigwin', 0.7);
        clearTimeout(this.rewardHide);
        this.rewardHide = setTimeout(() => box.classList.add('hidden'), 2000);
    },

    toast(text) {
        if (this.game && this.game.showMessage) this.game.showMessage(text, 1800);
    },

    // ---------- 介面 ----------
    buildUI() {
        const area = document.getElementById('gameArea');
        const bar = document.createElement('div');
        bar.id = 'metaBar';
        bar.innerHTML = `
            <button class="meta-entry" data-tab="sign"><img src="assets/images/meta/day_big.png" alt=""><span>簽到</span><i class="dot"></i></button>
            <button class="meta-entry vip" data-tab="vip"><b id="metaVipLv">VIP0</b><span>VIP</span><i class="dot"></i></button>
            <button class="meta-entry" data-tab="pass"><img src="assets/images/meta/luckybag.png" alt=""><span>通行證</span><i class="dot"></i></button>
            <button class="meta-entry" data-tab="shop"><img src="assets/images/art/coin.png" alt=""><span>商城</span><i class="dot"></i></button>`;
        area.appendChild(bar);
        bar.querySelectorAll('.meta-entry').forEach(btn => btn.addEventListener('click', (e) => {
            e.stopPropagation();
            SFX.play('click');
            this.open(btn.dataset.tab);
        }));

        const modal = document.createElement('div');
        modal.id = 'metaModal';
        modal.className = 'hidden';
        modal.innerHTML = `
            <div class="meta-box">
                <div class="meta-title"><span></span></div>
                <button class="meta-close" aria-label="關閉"></button>
                <div class="meta-tabs">
                    <button data-tab="sign">每日簽到</button><button data-tab="vip">VIP 特權</button><button data-tab="pass">通行證</button><button data-tab="shop">商城</button>
                </div>
                <div class="meta-body"></div>
            </div>`;
        area.appendChild(modal);
        modal.querySelector('.meta-close').addEventListener('click', () => { SFX.play('click'); this.close(); });
        modal.addEventListener('click', (e) => { if (e.target === modal) this.close(); });
        modal.querySelectorAll('.meta-tabs button').forEach(b => b.addEventListener('click', () => { SFX.play('click'); this.open(b.dataset.tab); }));
        modal.querySelector('.meta-body').addEventListener('click', (e) => this.onAction(e));

        const reward = document.createElement('div');
        reward.id = 'metaReward';
        reward.className = 'hidden';
        reward.innerHTML = `<img class="mr-bg" src="assets/images/meta/title_bg.png" alt=""><img class="mr-title" src="assets/images/meta/title_congrats.png" alt=""><div class="mr-sub"></div><div class="mr-amount"></div>`;
        area.appendChild(reward);
    },

    refresh() {
        if (!this.data) return;
        const set = (tab, on) => {
            const dot = document.querySelector(`#metaBar [data-tab="${tab}"] .dot`);
            if (dot) dot.classList.toggle('on', on);
        };
        set('sign', this.canSign());
        set('vip', this.vipLevel() > 0 && this.data.vipGift !== this.today());
        set('pass', this.passClaimable() > 0);
        set('shop', !this.soldOut(this.PACKS[1]));
        const lv = document.getElementById('metaVipLv');
        if (lv) lv.textContent = `VIP${this.vipLevel()}`;
        if (this.tab && !document.getElementById('metaModal').classList.contains('hidden')) {
            // 面板開著時只更新會跳動的數字，避免整個重畫
            const coins = document.getElementById('metaCoins');
            if (coins) coins.textContent = Utils.formatNumber(Math.floor(this.game.coins));
        }
    },

    open(tab) {
        this.tab = tab;
        const modal = document.getElementById('metaModal');
        modal.classList.remove('hidden');
        modal.querySelectorAll('.meta-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
        const titles = { sign: '每日簽到', vip: 'VIP 特權', pass: '黃金通行證', shop: '商城' };
        modal.querySelector('.meta-title span').textContent = titles[tab];
        this.render();
    },

    close() {
        document.getElementById('metaModal').classList.add('hidden');
        this.tab = null;
    },

    coinLine() {
        return `<div class="meta-wallet">持有金幣 <img src="assets/images/art/coin.png" alt=""><b id="metaCoins">${Utils.formatNumber(Math.floor(this.game.coins))}</b></div>`;
    },

    render() {
        const body = document.querySelector('#metaModal .meta-body');
        const html = { sign: () => this.renderSign(), vip: () => this.renderVip(), pass: () => this.renderPass(), shop: () => this.renderShop() }[this.tab];
        body.innerHTML = html ? html() : '';
    },

    renderSign() {
        const idx = this.signIndex();
        const can = this.canSign();
        const bonus = this.vipSignBonus();
        const cells = this.SIGN.map((amount, i) => {
            const done = can ? i < idx : i <= idx;
            const now = can && i === idx;
            const big = i === 6;
            const val = Math.round(amount * (100 + bonus) / 100);
            return `<div class="sign-cell${done ? ' done' : ''}${now ? ' now' : ''}${big ? ' big' : ''}">
                <div class="sc-day">第 ${i + 1} 天</div>
                <img src="assets/images/meta/${big ? 'day_big' : 'day'}.png" alt="">
                <div class="sc-amount">${Utils.formatNumber(val)}</div>
                ${done ? '<img class="sc-got" src="assets/images/meta/got.png" alt="">' : ''}
            </div>`;
        }).join('');
        return `<div class="sign-grid">${cells}</div>
            <div class="meta-foot">
                <span class="meta-note">連續簽到 7 天領大獎，中斷會從第 1 天重來${bonus ? `｜VIP 加成 +${bonus}%` : ''}</span>
                <button class="meta-btn gold" data-act="sign" ${can ? '' : 'disabled'}>${can ? '立即簽到' : '明天再來'}</button>
            </div>`;
    },

    renderVip() {
        const lv = this.vipLevel();
        const max = this.VIP.length - 1;
        const next = this.VIP[Math.min(max, lv + 1)];
        const pct = lv >= max ? 100 : Math.min(100, (this.data.topup - this.VIP[lv]) / (next - this.VIP[lv]) * 100);
        const giftReady = lv > 0 && this.data.vipGift !== this.today();
        const rows = this.VIP.map((need, i) => `<tr class="${i === lv ? 'cur' : ''}">
            <td>VIP ${i}</td><td>${need ? this.ntd(need) : '-'}</td><td>${i ? `+${this.vipSignBonus(i)}%` : '-'}</td>
            <td>${i ? Utils.formatNumber(this.vipGiftAmount(i)) : '-'}</td><td>${i ? `+${this.vipTopupBonus(i)}%` : '-'}</td></tr>`).join('');
        return `<div class="vip-wrap">
            <div class="vip-card">
                <div class="vip-badge">VIP<b>${lv}</b></div>
                <div class="vip-bar"><i style="width:${pct}%"></i></div>
                <div class="vip-need">${lv >= max ? '已達最高等級' : `累積儲值 ${this.ntd(this.data.topup)}，再儲值 ${this.ntd(next - this.data.topup)} 升到 VIP ${lv + 1}`}</div>
                <ul class="vip-perks">
                    <li>簽到獎勵 <b>+${this.vipSignBonus()}%</b></li>
                    <li>每日禮包 <b>${Utils.formatNumber(this.vipGiftAmount())}</b> 金幣</li>
                    <li>儲值加贈 <b>${this.vipTopupBonus()}%</b> 金幣</li>
                </ul>
                <button class="meta-btn gold" data-act="vipgift" ${giftReady ? '' : 'disabled'}>${lv === 0 ? '儲值即可成為 VIP' : giftReady ? '領取每日禮包' : '今天已領取'}</button>
            </div>
            <div class="vip-table"><table><thead><tr><th>等級</th><th>累積儲值</th><th>簽到加成</th><th>每日禮包</th><th>儲值加贈</th></tr></thead><tbody>${rows}</tbody></table></div>
        </div>`;
    },

    renderPass() {
        const lv = this.passLevel();
        const inLv = lv >= this.PASS_LEVELS ? this.PASS_XP : this.data.passXp % this.PASS_XP;
        const cell = (i, premium) => {
            const r = this.passReward(i, premium);
            const claimed = (premium ? this.data.passPrem : this.data.passFree).includes(i);
            const locked = premium && !this.data.passPremium;
            const ready = i <= lv && !claimed && !locked;
            const icon = r.card ? `assets/images/art/${this.CARDS[r.card].icon}.png` : 'assets/images/art/coin.png';
            return `<button class="pass-cell ${premium ? 'prem' : 'free'}${claimed ? ' claimed' : ''}${ready ? ' ready' : ''}${locked ? ' locked' : ''}"
                data-act="pass" data-lv="${i}" data-prem="${premium ? 1 : 0}" ${ready ? '' : 'disabled'}>
                <img src="${icon}" alt=""><span>${r.coins ? Utils.formatNumber(r.coins) : `×${r.n}`}</span>
                ${claimed ? '<img class="pc-got" src="assets/images/meta/got.png" alt="">' : ''}
            </button>`;
        };
        const cols = [];
        for (let i = 1; i <= this.PASS_LEVELS; i++) {
            cols.push(`<div class="pass-col${i <= lv ? ' reached' : ''}"><div class="pass-lv">${i}</div>${cell(i, false)}${cell(i, true)}</div>`);
        }
        return `<div class="pass-head">
                <div class="pass-level">等級 <b>${lv}</b> / ${this.PASS_LEVELS}</div>
                <div class="vip-bar pass-bar"><i style="width:${inLv / this.PASS_XP * 100}%"></i></div>
                <div class="pass-xp">${Utils.formatNumber(inLv)} / ${Utils.formatNumber(this.PASS_XP)}（押注 1 金幣 = 1 經驗）</div>
                ${this.data.passPremium
                    ? '<span class="pass-owned">已開通黃金通行證</span>'
                    : `<button class="meta-btn red" data-act="buypass">開通黃金通行證 ${this.ntd(this.PASS_NTD)}</button>`}
            </div>
            <div class="pass-rows"><div class="pass-label"><span>免費</span><span class="gold">黃金</span></div><div class="pass-track">${cols.join('')}</div></div>
            <div class="meta-foot">${this.coinLine()}<button class="meta-btn gold" data-act="passall" ${this.passClaimable() ? '' : 'disabled'}>一鍵領取（${this.passClaimable()}）</button></div>`;
    },

    renderShop() {
        const bonus = this.vipTopupBonus();
        const first = !this.data.topup;
        const coinCards = this.TOPUP.map(p => {
            const coins = Math.round(p.coins * (first && p.id === 'c30' ? 2 : 1) * (100 + bonus) / 100);
            return `<div class="shop-item topup">
                ${p.tag ? `<div class="shop-ribbon">${p.tag}</div>` : ''}
                <img class="shop-pic" src="assets/images/art/coin.png" alt="">
                <div class="shop-name">${Utils.formatNumber(coins)}</div>
                <div class="shop-desc">金幣${bonus ? `（含 VIP 加贈 ${bonus}%）` : ''}</div>
                <button class="meta-btn gold" data-act="buy" data-id="${p.id}">${this.ntd(p.ntd)}</button>
            </div>`;
        }).join('');
        const packCards = this.PACKS.map(p => {
            const sold = this.soldOut(p);
            return `<div class="shop-item pack">
                ${p.tag ? `<div class="shop-ribbon">${p.tag}</div>` : ''}
                <img class="shop-pic" src="assets/images/${p.icon}.png" alt="">
                <div class="shop-name">${p.name}</div>
                <div class="shop-desc">${p.desc}</div>
                <button class="meta-btn red" data-act="buy" data-id="${p.id}" ${sold ? 'disabled' : ''}>${sold ? '已購買' : this.ntd(p.ntd)}</button>
            </div>`;
        }).join('');
        const owned = Object.entries(this.CARDS).map(([k, c]) => `<span><img src="assets/images/art/${c.icon}.png" alt="">${c.name} ×${this.cards(k)}</span>`).join('');
        const test = typeof this.payment === 'function' && this.isPayTest() ? '<span class="pay-test">測試模式・不會真的扣款</span>' : '';
        return `<div class="shop-section">儲值金幣${test}</div><div class="shop-grid topups">${coinCards}</div>
            <div class="shop-section">禮包</div><div class="shop-grid packs">${packCards}</div>
            <div class="meta-foot">${this.coinLine()}<div class="shop-owned">${owned}</div></div>`;
    },

    onAction(e) {
        const btn = e.target.closest('[data-act]');
        if (!btn || btn.disabled) return;
        SFX.play('click');
        const act = btn.dataset.act;
        const d = this.data;
        if (act === 'sign' && this.canSign()) {
            const idx = this.signIndex();
            const amount = Math.round(this.SIGN[idx] * (100 + this.vipSignBonus()) / 100);
            d.streak = (d.lastSign === this.today(-1) ? d.streak : 0) + 1;
            d.lastSign = this.today();
            this.give({ coins: amount }, `第 ${idx + 1} 天簽到`);
        } else if (act === 'vipgift' && this.vipLevel() > 0 && d.vipGift !== this.today()) {
            d.vipGift = this.today();
            this.give({ coins: this.vipGiftAmount() }, `VIP ${this.vipLevel()} 每日禮包`);
        } else if (act === 'buypass' && !d.passPremium) {
            this.checkout({ id: 'pass', name: '黃金通行證', ntd: this.PASS_NTD });
        } else if (act === 'pass') {
            this.claimPass(+btn.dataset.lv, btn.dataset.prem === '1');
        } else if (act === 'passall') {
            const lv = this.passLevel();
            let coins = 0;
            const cards = {};
            for (let i = 1; i <= lv; i++) {
                [[false, d.passFree], [true, d.passPrem]].forEach(([prem, list]) => {
                    if (list.includes(i) || (prem && !d.passPremium)) return;
                    list.push(i);
                    const r = this.passReward(i, prem);
                    if (r.coins) coins += r.coins;
                    if (r.card) cards[r.card] = (cards[r.card] || 0) + r.n;
                });
            }
            Object.entries(cards).forEach(([k, n]) => { d.cards[k] += n; });
            this.give({ coins }, '通行證獎勵');
        } else if (act === 'buy') {
            const p = this.TOPUP.find(x => x.id === btn.dataset.id) || this.PACKS.find(x => x.id === btn.dataset.id);
            if (p && !this.soldOut(p)) this.checkout(p);
        }
        this.render();
    },

    claimPass(lv, prem) {
        const list = prem ? this.data.passPrem : this.data.passFree;
        if (lv > this.passLevel() || list.includes(lv) || (prem && !this.data.passPremium)) return;
        list.push(lv);
        this.give(this.passReward(lv, prem), `通行證第 ${lv} 級`);
    },

    // ---------- 真錢購買 ----------
    // 金流還沒串接：Meta.payment 是 null 時只顯示「尚未開放」，不會收任何錢
    checkout(product) {
        if (typeof this.payment !== 'function') {
            this.notice('儲值尚未開放', `「${product.name || this.describeTopup(product)}」售價 ${this.ntd(product.ntd)}。金流還在串接中，目前無法付款，開放後就能購買。`);
            return;
        }
        Promise.resolve(this.payment(product))
            .then(ok => { if (ok !== false) this.grant(product); })
            .catch(() => this.notice('付款沒有完成', '這筆沒有扣款，請再試一次。'));
    },

    describeTopup(p) { return `${Utils.formatNumber(p.coins)} 金幣`; },

    // 付款成功後發貨
    grant(product) {
        const d = this.data;
        d.topup += product.ntd;
        d.bought[product.id] = product.daily ? this.today() : true;
        if (product.id === 'pass') {
            d.passPremium = true;
            this.save();
            this.celebrate('黃金通行證', '開通成功');
        } else if (product.coins) {
            const first = d.topup === product.ntd && product.id === 'c30';
            const coins = Math.round(product.coins * (first ? 2 : 1) * (100 + this.vipTopupBonus()) / 100);
            this.give({ coins }, '儲值成功');
        } else if (product.give) {
            const g = product.give;
            if (g.combo) Object.keys(this.CARDS).forEach(k => { d.cards[k] += g.combo; });
            if (g.card) d.cards[g.card] += g.n;
            let coins = g.coins || 0;
            if (g.bag) {
                const roll = Math.random();
                coins = roll < 0.6 ? Utils.randomInt(3000, 6000) : roll < 0.9 ? Utils.randomInt(6000, 15000) : roll < 0.98 ? Utils.randomInt(15000, 40000) : 100000;
            }
            if (coins) this.give({ coins }, `${product.name}`);
            else { this.save(); this.celebrate(product.desc, product.name); }
        }
        this.render();
    },

    notice(title, text, buttons = null) {
        let box = document.getElementById('metaNotice');
        if (!box) {
            box = document.createElement('div');
            box.id = 'metaNotice';
            document.getElementById('metaModal').appendChild(box);
        }
        const list = buttons || [{ text: '知道了', cls: 'gold' }];
        box.innerHTML = `<div class="mn-card"><div class="mn-title">${title}</div><div class="mn-text">${text}</div><div class="mn-row"></div></div>`;
        const row = box.querySelector('.mn-row');
        list.forEach(b => {
            const btn = document.createElement('button');
            btn.className = `meta-btn ${b.cls}`;
            btn.textContent = b.text;
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                SFX.play('click');
                box.classList.add('hidden');
                if (b.onClick) b.onClick();
            });
            row.appendChild(btn);
        });
        box.classList.remove('hidden');
    }
};
