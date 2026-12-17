// 遊戲外圍系統：每日簽到、VIP 等級、通行證、商城、救濟金
// 全部用遊戲金幣運作，進度存在瀏覽器（localStorage）
const Meta = {
    KEY: 'fishMeta',
    data: null,
    game: null,
    lastBet: 0,
    tab: null,

    SIGN: [200, 300, 500, 800, 1000, 1500, 3000],
    VIP: [0, 2000, 8000, 25000, 60000, 150000, 400000, 1000000, 3000000],
    PASS_LEVELS: 30,
    PASS_XP: 800,
    PASS_PRICE: 5000,
    RELIEF: 1000,
    CARDS: {
        doubleScore: { name: '雙倍卡', icon: 'ic_double' },
        luckyShot: { name: '幸運卡', icon: 'ic_lucky' },
        rapidFire: { name: '連發卡', icon: 'ic_rapid' }
    },
    SHOP: [
        { id: 'double10', name: '雙倍卡 ×10', desc: '15 秒內贏分翻倍，10 次', icon: 'art/ic_double', price: 2400, give: { card: 'doubleScore', n: 10 }, was: 3000 },
        { id: 'lucky10', name: '幸運卡 ×10', desc: '捕獲率 3 倍，每次 5 發', icon: 'art/ic_lucky', price: 900, give: { card: 'luckyShot', n: 10 }, was: 1200 },
        { id: 'rapid10', name: '連發卡 ×10', desc: '10 秒內射速翻倍，10 次', icon: 'art/ic_rapid', price: 450, give: { card: 'rapidFire', n: 10 }, was: 600 },
        { id: 'bag', name: '幸運福袋', desc: '隨機 200 ~ 10,000 金幣', icon: 'meta/luckybag', price: 1000, give: { bag: true } },
        { id: 'combo', name: '豪華道具包', desc: '三種道具卡各 5 張', icon: 'meta/day_big', price: 2000, give: { combo: 5 }, was: 2400 }
    ],

    // ---------- 存檔 ----------
    load() {
        let d = {};
        try { d = JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch (e) { d = {}; }
        this.data = Object.assign({
            coins: null, lastSign: '', streak: 0, vipExp: 0, vipGift: '',
            passXp: 0, passPremium: false, passFree: [], passPrem: [],
            cards: { doubleScore: 0, luckyShot: 0, rapidFire: 0 },
            dealDay: '', dealBought: '', relief: ''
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

    start(game) {
        if (this.game) return;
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
            const vipBefore = this.vipLevel();
            const passBefore = this.passLevel();
            this.data.vipExp += delta;
            this.data.passXp += delta;
            if (this.vipLevel() > vipBefore) this.toast(`恭喜升級 VIP ${this.vipLevel()}！`);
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
        this.VIP.forEach((need, i) => { if (this.data.vipExp >= need) lv = i; });
        return lv;
    },
    vipSignBonus(lv = this.vipLevel()) { return lv * 10; },          // 簽到加成 %
    vipGiftAmount(lv = this.vipLevel()) { return lv * 300; },        // 每日禮包
    vipDiscount(lv = this.vipLevel()) { return Math.min(24, lv * 3); }, // 商城折扣 %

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

    price(item) { return Math.round(item.price * (100 - this.vipDiscount()) / 100); },
    deal() {
        // 今日特惠：每天換一個道具包，打五折
        const idx = new Date().getDate() % 3;
        const base = this.SHOP[idx];
        return { ...base, id: 'deal', name: base.name, price: Math.round(base.was / 2), was: base.was };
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
        set('shop', this.data.dealBought !== this.today());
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
        const pct = lv >= max ? 100 : Math.min(100, (this.data.vipExp - this.VIP[lv]) / (next - this.VIP[lv]) * 100);
        const giftReady = lv > 0 && this.data.vipGift !== this.today();
        const rows = this.VIP.map((need, i) => `<tr class="${i === lv ? 'cur' : ''}">
            <td>VIP ${i}</td><td>${Utils.formatNumber(need)}</td><td>${i ? `+${this.vipSignBonus(i)}%` : '-'}</td>
            <td>${i ? Utils.formatNumber(this.vipGiftAmount(i)) : '-'}</td><td>${i ? `${100 - this.vipDiscount(i)} 折`.replace(/(\d)(\d) 折/, '$1.$2 折').replace('.0 折', ' 折') : '-'}</td></tr>`).join('');
        return `<div class="vip-wrap">
            <div class="vip-card">
                <div class="vip-badge">VIP<b>${lv}</b></div>
                <div class="vip-bar"><i style="width:${pct}%"></i></div>
                <div class="vip-need">${lv >= max ? '已達最高等級' : `再押注 ${Utils.formatNumber(next - this.data.vipExp)} 金幣升到 VIP ${lv + 1}`}</div>
                <ul class="vip-perks">
                    <li>簽到獎勵 <b>+${this.vipSignBonus()}%</b></li>
                    <li>每日禮包 <b>${Utils.formatNumber(this.vipGiftAmount())}</b> 金幣</li>
                    <li>商城折扣 <b>${this.vipDiscount()}%</b></li>
                </ul>
                <button class="meta-btn gold" data-act="vipgift" ${giftReady ? '' : 'disabled'}>${lv === 0 ? '升到 VIP1 解鎖禮包' : giftReady ? '領取每日禮包' : '今天已領取'}</button>
            </div>
            <div class="vip-table"><table><thead><tr><th>等級</th><th>累積押注</th><th>簽到加成</th><th>每日禮包</th><th>商城折扣</th></tr></thead><tbody>${rows}</tbody></table></div>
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
                    : `<button class="meta-btn red" data-act="buypass">開通黃金通行證 <img src="assets/images/art/coin.png" alt="">${Utils.formatNumber(this.PASS_PRICE)}</button>`}
            </div>
            <div class="pass-rows"><div class="pass-label"><span>免費</span><span class="gold">黃金</span></div><div class="pass-track">${cols.join('')}</div></div>
            <div class="meta-foot">${this.coinLine()}<button class="meta-btn gold" data-act="passall" ${this.passClaimable() ? '' : 'disabled'}>一鍵領取（${this.passClaimable()}）</button></div>`;
    },

    renderShop() {
        const disc = this.vipDiscount();
        const deal = this.deal();
        const dealDone = this.data.dealBought === this.today();
        const card = (item, special) => {
            const price = special ? item.price : this.price(item);
            const sold = special && dealDone;
            return `<div class="shop-item${special ? ' deal' : ''}">
                ${special ? '<div class="shop-ribbon">今日 5 折</div>' : ''}
                <img class="shop-pic" src="assets/images/${item.icon}.png" alt="">
                <div class="shop-name">${item.name}</div>
                <div class="shop-desc">${item.desc}</div>
                ${item.was ? `<div class="shop-was">原價 ${Utils.formatNumber(item.was)}</div>` : '<div class="shop-was">&nbsp;</div>'}
                <button class="meta-btn ${special ? 'red' : 'purple'}" data-act="buy" data-id="${item.id}" ${sold ? 'disabled' : ''}>
                    ${sold ? '今日已購買' : `<img src="assets/images/art/coin.png" alt="">${Utils.formatNumber(price)}`}
                </button>
            </div>`;
        };
        const owned = Object.entries(this.CARDS).map(([k, c]) => `<span><img src="assets/images/art/${c.icon}.png" alt="">${c.name} ×${this.cards(k)}</span>`).join('');
        return `<div class="shop-grid">${card(deal, true)}${this.SHOP.map(i => card(i, false)).join('')}</div>
            <div class="meta-foot">${this.coinLine()}<div class="shop-owned">${owned}</div>${disc ? `<span class="meta-note">VIP 折扣 ${disc}%</span>` : ''}</div>`;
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
            if (!this.pay(this.PASS_PRICE)) return;
            d.passPremium = true;
            this.save();
            this.celebrate('黃金通行證', '開通成功');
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
            this.buy(btn.dataset.id);
        }
        this.render();
    },

    claimPass(lv, prem) {
        const list = prem ? this.data.passPrem : this.data.passFree;
        if (lv > this.passLevel() || list.includes(lv) || (prem && !this.data.passPremium)) return;
        list.push(lv);
        this.give(this.passReward(lv, prem), `通行證第 ${lv} 級`);
    },

    pay(amount) {
        if (this.game.coins < amount) {
            this.toast('金幣不足！');
            return false;
        }
        this.game.coins -= amount;
        this.game.updateUI();
        return true;
    },

    buy(id) {
        const d = this.data;
        let item;
        let price;
        if (id === 'deal') {
            if (d.dealBought === this.today()) return;
            item = this.deal();
            price = item.price;
        } else {
            item = this.SHOP.find(i => i.id === id);
            if (!item) return;
            price = this.price(item);
        }
        if (!this.pay(price)) return;
        if (id === 'deal') d.dealBought = this.today();
        const g = item.give;
        if (g.card) {
            this.give({ card: g.card, n: g.n }, '購買成功');
        } else if (g.combo) {
            Object.keys(this.CARDS).forEach(k => { d.cards[k] += g.combo; });
            this.save();
            this.celebrate(`三種道具卡各 ×${g.combo}`, '購買成功');
        } else if (g.bag) {
            // 福袋：大多小獎，少數大獎
            const roll = Math.random();
            const coins = roll < 0.6 ? Utils.randomInt(200, 900) : roll < 0.9 ? Utils.randomInt(900, 2500) : roll < 0.98 ? Utils.randomInt(2500, 6000) : 10000;
            this.give({ coins }, '福袋開出');
        }
    }
};
