// 多人搶魚：用 PeerJS（WebRTC）讓瀏覽器直接連線，不需要自己的伺服器。
//
// 架構：開房的人是「主機」，跑完整的魚群世界並決定每一條魚被誰打死；
// 加入的人是「訪客」，畫面上的魚跟著主機的快照同步，打中魚時把傷害送給主機。
// 每個人看到自己在畫面正中間，其他玩家坐在左右兩側的座位。
const Net = {
    MAX_PLAYERS: 3,
    PEER_PREFIX: 'shenzhong-fish-',
    PEERJS_URL: 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    SNAPSHOT_MS: 100,
    STATUS_MS: 400,

    mode: 'solo', // 'solo' | 'host' | 'guest'
    game: null,
    peer: null,
    code: '',
    mySeat: 0,
    remoteSeat: null, // 主機處理訪客擊殺時，暫存獎勵要給哪個座位
    players: {},      // seat → { c: 金幣, b: 押注 }
    peers: {},        // seat → 畫面上的其他玩家炮台
    conns: {},        // 主機：seat → 連線
    hostConn: null,   // 訪客：連到主機的連線
    deadQueue: [],
    snapTimer: null,
    statusTimer: null,
    lastSnapAt: 0,

    isGuest() { return this.mode === 'guest'; },
    isHost() { return this.mode === 'host'; },
    isOnline() { return this.mode !== 'solo'; },

    // ---------- 連線 ----------
    loadLibrary() {
        if (window.Peer) return Promise.resolve();
        if (this.libPromise) return this.libPromise;
        this.libPromise = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = this.PEERJS_URL;
            s.onload = () => resolve();
            s.onerror = () => { this.libPromise = null; reject(new Error('無法載入連線元件，請檢查網路')); };
            document.head.appendChild(s);
        });
        return this.libPromise;
    },

    makeCode() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let code = '';
        for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
        return code;
    },

    describeError(err) {
        const type = err && err.type;
        if (type === 'peer-unavailable') return '找不到這個房間，請確認代碼';
        if (type === 'network' || type === 'server-error' || type === 'socket-error') return '連線伺服器失敗，請稍後再試';
        if (type === 'browser-incompatible') return '這個瀏覽器不支援多人連線';
        return (err && err.message) || '連線失敗';
    },

    async host(game) {
        await this.loadLibrary();
        this.game = game;
        for (let attempt = 0; attempt < 4; attempt++) {
            const code = this.makeCode();
            try {
                this.peer = await this.openPeer(this.PEER_PREFIX + code);
                this.code = code;
                break;
            } catch (err) {
                if (err.type !== 'unavailable-id' || attempt === 3) throw new Error(this.describeError(err));
            }
        }
        this.mode = 'host';
        this.mySeat = 0;
        this.players = { 0: { c: game.coins, b: game.currentBet } };
        this.peer.on('connection', conn => this.acceptGuest(conn));
        this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch (e) { /* 已關閉 */ } });
        this.snapTimer = setInterval(() => this.sendSnapshot(), this.SNAPSHOT_MS);
        this.updateSeats();
        return this.code;
    },

    openPeer(id) {
        return new Promise((resolve, reject) => {
            const peer = id ? new window.Peer(id) : new window.Peer();
            const fail = err => { peer.destroy(); reject(err); };
            peer.once('open', () => { peer.off('error', fail); resolve(peer); });
            peer.once('error', fail);
        });
    },

    async join(game, rawCode) {
        const code = String(rawCode || '').trim().toUpperCase();
        if (!/^[A-Z0-9]{5}$/.test(code)) throw new Error('請輸入 5 碼房間代碼');
        await this.loadLibrary();
        this.game = game;
        let peer;
        try {
            peer = await this.openPeer();
        } catch (err) {
            throw new Error(this.describeError(err));
        }
        this.peer = peer;
        const conn = peer.connect(this.PEER_PREFIX + code, { reliable: true });
        const welcome = await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('房間沒有回應，請確認代碼或稍後再試')), 12000);
            peer.on('error', err => { clearTimeout(timer); reject(new Error(this.describeError(err))); });
            conn.on('data', msg => {
                if (msg.t === 'welcome') { clearTimeout(timer); resolve(msg); }
                else if (msg.t === 'full') { clearTimeout(timer); reject(new Error('房間已滿（最多 3 人）')); }
            });
            conn.on('open', () => conn.send({ t: 'hello' }));
        }).catch(err => { peer.destroy(); this.peer = null; throw err; });

        this.code = code;
        this.mode = 'guest';
        this.hostConn = conn;
        this.mySeat = welcome.seat;
        this.players = welcome.players || {};
        game.fishManager.fishes = [];
        game.fishManager.currentBoss = null;
        conn.on('data', msg => this.onHostMessage(msg));
        conn.on('close', () => this.hostLeft());
        peer.on('disconnected', () => this.hostLeft());
        this.statusTimer = setInterval(() => this.sendStatus(), this.STATUS_MS);
        this.updateSeats();
        return code;
    },

    // ---------- 主機端 ----------
    acceptGuest(conn) {
        conn.on('open', () => {
            const seat = [1, 2].find(s => !this.conns[s]);
            if (seat === undefined) {
                conn.send({ t: 'full' });
                setTimeout(() => conn.close(), 300);
                return;
            }
            this.conns[seat] = conn;
            this.players[seat] = { c: 0, b: 1 };
            conn.on('data', msg => this.onGuestMessage(seat, msg));
            conn.on('close', () => this.dropGuest(seat));
            conn.on('error', () => this.dropGuest(seat));
            conn.send({ t: 'welcome', seat, players: this.players });
            this.game.showMessage(`玩家 ${seat + 1} 加入了房間`, 1600);
            this.updateSeats();
        });
    },

    dropGuest(seat) {
        if (!this.conns[seat]) return;
        delete this.conns[seat];
        delete this.players[seat];
        delete this.peers[seat];
        this.game.showMessage(`玩家 ${seat + 1} 離開了房間`, 1600);
        this.updateSeats();
    },

    broadcast(msg, exceptSeat = null) {
        Object.entries(this.conns).forEach(([seat, conn]) => {
            if (Number(seat) === exceptSeat || !conn.open) return;
            try { conn.send(msg); } catch (e) { /* 連線中斷 */ }
        });
    },

    onGuestMessage(seat, msg) {
        if (!msg || typeof msg !== 'object') return;
        switch (msg.t) {
            case 'hit':
                this.applyRemoteHit(seat, msg.id, Number(msg.d) || 0, Number(msg.s) || 0, Number(msg.k) || 1, !!msg.x2);
                break;
            case 'shot':
                this.showPeerShot(seat, msg.x, msg.y);
                this.broadcast({ t: 'shot', s: seat, x: msg.x, y: msg.y }, seat);
                break;
            case 'st':
                this.players[seat] = { c: Math.max(0, Math.floor(msg.c) || 0), b: Math.max(1, Math.floor(msg.b) || 1) };
                this.updateSeats();
                break;
            case 'freeze':
                this.game.fishManager.fishes.forEach(f => f.freeze(GAME_CONFIG.SPECIAL_SKILLS.FREEZE.duration));
                if (typeof Utils !== 'undefined') Utils.createIceEffect();
                this.game.showMessage(`玩家 ${seat + 1} 使用了冰凍！`, 1400);
                break;
        }
    },

    // 主機：訪客的一發也照同一套賠率規則判定（押注 stake、幸運倍數 luck）
    applyRemoteHit(seat, id, damage, stake, luck, doubled) {
        const game = this.game;
        const fish = game.fishManager.fishes.find(f => f.id === id && !f.isDead);
        if (!fish) return;
        const maxBet = GAME_CONFIG.BET_SYSTEM?.MAX_BET || 1000;
        const safeStake = Math.min(Math.max(0, stake), maxBet * 40);
        const safeLuck = Math.min(3, Math.max(1, luck));
        this.remoteSeat = seat;
        try {
            const result = game.fishManager.hitFish(fish, Math.min(damage, 5000), false, safeStake, safeLuck);
            if (result.killed) {
                if (doubled) result.coins *= 2;
                if (fish === game.autoLaserTarget) game.autoLaserTarget = null;
                game.handleFishCaught(fish, result.score, result.coins, { alreadyRemoved: true });
            }
        } finally {
            this.remoteSeat = null;
        }
    },

    // 主機：記下誰打死了哪條魚，通知所有人
    creditKill(seat, fish, coins) {
        const msg = { t: 'kill', i: fish.id, s: seat, c: coins, x: Math.round(fish.x), y: Math.round(fish.y), b: fish.isBoss ? 1 : 0 };
        this.broadcast(msg);
        if (seat !== this.mySeat && coins > 0) this.showOtherWin(seat, msg.x, msg.y, coins);
    },

    sendBonus(seat, amount, x, y) {
        const conn = this.conns[seat];
        if (conn && conn.open) conn.send({ t: 'bonus', c: amount, x: Math.round(x), y: Math.round(y) });
    },

    noteDeath(fish) {
        if (this.isHost() && fish && fish.id) this.deadQueue.push(fish.id);
    },

    sendSnapshot() {
        if (!this.isHost() || !Object.keys(this.conns).length) {
            this.deadQueue.length = 0;
            return;
        }
        const game = this.game;
        this.players[0] = { c: game.coins, b: game.currentBet };
        const bossNames = GAME_CONFIG.BOSS_SYSTEM.BOSS_TYPES.map(b => b.name);
        const fish = game.fishManager.fishes.filter(f => !f.isDead).map(f => {
            let flags = 0;
            if (f.isBoss) flags |= 1;
            if (f.isFrozen) flags |= 2;
            if (f.fleeing) flags |= 4;
            if (f.tideFish) flags |= 8;
            const bossIndex = f.type < 0 ? bossNames.indexOf(f.name) : -1;
            return [f.id, f.type, bossIndex, Math.round(f.x), Math.round(f.y),
                Math.round((f.angle || 0) * 100), Math.round(f.health / (f.maxHealth || 1) * 1000), flags];
        });
        const tide = game.tide || {};
        this.broadcast({
            t: 'snap',
            f: fish,
            d: this.deadQueue.splice(0),
            p: this.players,
            sc: GameAssets.scene,
            ns: GameAssets.nextScene,
            sw: GameAssets.sweepX === null ? null : Math.round(GameAssets.sweepX),
            tp: tide.phase || null
        });
    },

    // ---------- 訪客端 ----------
    onHostMessage(msg) {
        if (!msg || typeof msg !== 'object') return;
        switch (msg.t) {
            case 'snap': this.applySnapshot(msg); break;
            case 'kill': this.onKill(msg); break;
            case 'shot': this.showPeerShot(msg.s, msg.x, msg.y); break;
            case 'bonus':
                this.game.coins += msg.c;
                this.game.totalWinAmount += msg.c;
                FX.reward(msg.x, msg.y, msg.c, { big: true, title: ['JACKPOT', '彩金獎勵'] });
                break;
        }
    },

    send(msg) {
        if (this.hostConn && this.hostConn.open) {
            try { this.hostConn.send(msg); } catch (e) { /* 連線中斷 */ }
        }
    },

    sendStatus() {
        if (this.isGuest()) this.send({ t: 'st', c: this.game.coins, b: this.game.currentBet });
    },

    applySnapshot(msg) {
        const fm = this.game.fishManager;
        const now = performance.now();
        const frames = this.lastSnapAt ? Math.max(1, (now - this.lastSnapAt) / 16.7) : 6;
        this.lastSnapAt = now;
        const bossTypes = GAME_CONFIG.BOSS_SYSTEM.BOSS_TYPES;
        const byId = new Map(fm.fishes.map(f => [f.id, f]));
        const seen = new Set();
        const firstSnapshot = !this.gotSnapshot;
        this.gotSnapshot = true;

        (msg.f || []).forEach(([id, type, bossIndex, x, y, angle, hp, flags]) => {
            seen.add(id);
            let fish = byId.get(id);
            if (!fish) {
                fish = this.createProxy(id, type, bossIndex, x, y, flags, bossTypes);
                if (!fish) return;
                fm.fishes.push(fish);
                if (fish.isBoss) {
                    fm.currentBoss = fish;
                    if (!firstSnapshot) FX.bossWarning(fish.name);
                }
            } else {
                fish.netVx = (x - fish.netX) / frames;
                fish.netVy = (y - fish.netY) / frames;
            }
            fish.netX = x;
            fish.netY = y;
            fish.netAge = 0;
            fish.netAngle = angle / 100;
            fish.health = hp / 1000 * fish.maxHealth;
            fish.isFrozen = !!(flags & 2);
            fish.fleeing = !!(flags & 4);
        });

        (msg.d || []).forEach(id => this.removeProxy(id, true));
        fm.fishes = fm.fishes.filter(f => seen.has(f.id) || f.isDead);
        if (fm.currentBoss && !fm.fishes.includes(fm.currentBoss)) fm.currentBoss = null;

        if (msg.p) {
            this.players = msg.p;
            this.updateSeats();
        }
        if (msg.sc && msg.sc !== GameAssets.scene) GameAssets.setScene(msg.sc);
        GameAssets.nextScene = msg.ns || null;
        GameAssets.sweepX = msg.sw === null || msg.sw === undefined ? null : msg.sw;
        if (msg.tp === 'warn' && this.lastTidePhase !== 'warn' && !firstSnapshot) {
            FX.banner('tideBanner', 2000);
            SFX.play('boss', 0.4);
        }
        this.lastTidePhase = msg.tp;
    },

    createProxy(id, type, bossIndex, x, y, flags, bossTypes) {
        let fish;
        if (bossIndex >= 0 && bossTypes[bossIndex]) {
            const bt = bossTypes[bossIndex];
            fish = new Fish(x, y, { name: bt.name, size: bt.size, speed: bt.speed, color: bt.color, score: bt.score, health: bt.health, catchRate: 0.15, special: 'boss' });
            fish.maxHealth = bt.health;
        } else if (GAME_CONFIG.FISH_TYPES[type]) {
            fish = new Fish(x, y, type);
            if (flags & 1) fish.maxHealth = fish.score * 2;
        } else {
            return null;
        }
        fish.id = id;
        fish.isBoss = !!(flags & 1);
        fish.tideFish = !!(flags & 8);
        fish.netProxy = true;
        fish.netX = x;
        fish.netY = y;
        fish.netVx = 0;
        fish.netVy = 0;
        fish.netAge = 0;
        fish.animationTime = Math.random() * 6;
        return fish;
    },

    // 訪客：每一幀讓代理魚平滑地追上主機位置（以上次速度外插）
    updateGuestFish() {
        const fm = this.game.fishManager;
        fm.fishes.forEach(f => {
            if (f.hitFlash > 0) f.hitFlash--;
            if (f.isDead) return;
            f.netAge++;
            const frozen = f.isFrozen;
            const px = f.netX + (frozen ? 0 : f.netVx * f.netAge);
            const py = f.netY + (frozen ? 0 : f.netVy * f.netAge);
            f.x += (px - f.x) * 0.25;
            f.y += (py - f.y) * 0.25;
            let diff = f.netAngle - f.angle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            f.angle += diff * 0.25;
            f.animationTime += frozen ? 0 : 0.1;
        });
    },

    // 訪客打中魚：只顯示受擊閃光，傷害交給主機判定
    guestHit(fish, damage, stake = 0, luck = 1) {
        const miss = { score: 0, coins: 0, killed: false, fish };
        if (!fish || fish.isDead || !fish.netProxy) return miss;
        fish.hitFlash = 8;
        if (stake <= 0) return miss;   // 沒押錢的波及傷害不送給主機
        const doubled = this.game.items?.doubleScore?.active;
        this.send({ t: 'hit', id: fish.id, d: Math.round(damage * 10) / 10, s: Math.round(stake * 100) / 100, k: luck, x2: doubled ? 1 : 0 });
        return miss;
    },

    removeProxy(id, animate) {
        const fm = this.game.fishManager;
        const fish = fm.fishes.find(f => f.id === id);
        if (!fish) return null;
        fish.isDead = true;
        if (animate) FX.addDying(fish);
        fm.fishes = fm.fishes.filter(f => f !== fish);
        if (fm.currentBoss === fish) fm.currentBoss = null;
        if (this.game.autoLaserTarget === fish) this.game.autoLaserTarget = null;
        return fish;
    },

    onKill(msg) {
        const fish = this.removeProxy(msg.i, true);
        const game = this.game;
        if (msg.s === this.mySeat) {
            if (msg.c > 0) {
                game.coins += msg.c;
                game.totalWinAmount += msg.c;
                FX.reward(msg.x, msg.y, msg.c, msg.b ? { big: true } : {});
            }
            game.stats.fishCaught++;
            game.stats.combo++;
            game.comboTimer = game.comboTimeLimit;
            game.checkJackpot();
            if (fish) game.particles.push(...Utils.createParticles(msg.x, msg.y, 8, fish.color));
        } else if (msg.c > 0) {
            this.showOtherWin(msg.s, msg.x, msg.y, msg.c);
        }
    },

    hostLeft() {
        if (!this.isGuest()) return;
        this.leave();
        this.game.fishManager.fishes.forEach(f => { f.netProxy = false; });
        this.game.showMessage('房主已離開，改為單人遊戲', 2600);
    },

    leave() {
        clearInterval(this.snapTimer);
        clearInterval(this.statusTimer);
        this.snapTimer = this.statusTimer = null;
        Object.values(this.conns).forEach(c => { try { c.close(); } catch (e) { /* 已關閉 */ } });
        if (this.hostConn) { try { this.hostConn.close(); } catch (e) { /* 已關閉 */ } }
        if (this.peer) { try { this.peer.destroy(); } catch (e) { /* 已關閉 */ } }
        this.conns = {};
        this.hostConn = null;
        this.peer = null;
        this.mode = 'solo';
        this.players = {};
        this.peers = {};
        this.mySeat = 0;
        this.updateSeats();
    },

    // ---------- 共用：射擊與其他玩家 ----------
    localShot(x, y) {
        const msg = { x: Math.round(x), y: Math.round(y) };
        if (this.isHost()) this.broadcast({ t: 'shot', s: this.mySeat, ...msg });
        else if (this.isGuest()) this.send({ t: 'shot', ...msg });
    },

    localFreeze() {
        if (this.isGuest()) this.send({ t: 'freeze' });
    },

    // 其他玩家在我畫面上的座位：依座位號排序，第一位坐左邊、第二位坐右邊
    seatSlots() {
        const others = Object.keys(this.players).map(Number).filter(s => s !== this.mySeat).sort((a, b) => a - b);
        const slots = {};
        if (others[0] !== undefined) slots[others[0]] = 'L';
        if (others[1] !== undefined) slots[others[1]] = 'R';
        return slots;
    },

    slotPosition(slot) {
        return slot === 'L' ? { x: 190, y: 674 } : { x: 1180, y: 674 };
    },

    peerCannon(seat) {
        const slot = this.seatSlots()[seat];
        if (!slot) return null;
        const pos = this.slotPosition(slot);
        let peer = this.peers[seat];
        if (!peer || peer.slot !== slot) {
            const cannon = new Cannon(pos.x, pos.y);
            cannon.angle = -Math.PI / 2;
            peer = this.peers[seat] = { slot, cannon };
        }
        peer.cannon.power = (this.players[seat] && this.players[seat].b) || 1;
        return peer;
    },

    showPeerShot(seat, x, y) {
        const peer = this.peerCannon(seat);
        if (!peer || typeof x !== 'number' || typeof y !== 'number') return;
        const c = peer.cannon;
        c.angle = Math.atan2(y - c.y, x - c.x);
        c.recoilAnimation = 1;
        c.muzzleFlash = 1;
        this.game.sustainLaserBeam(`p${seat}`, () => this.peerCannon(seat)?.cannon, { x, y });
    },

    showOtherWin(seat, x, y, coins) {
        FX.popup(x, y - 10, `P${seat + 1} +${Utils.formatNumber(coins)}`, 24);
    },

    drawPeers(ctx) {
        if (!this.isOnline()) return;
        Object.keys(this.players).map(Number).forEach(seat => {
            if (seat === this.mySeat) return;
            const peer = this.peerCannon(seat);
            if (!peer) return;
            const c = peer.cannon;
            if (c.recoilAnimation > 0) c.recoilAnimation = Math.max(0, c.recoilAnimation - 0.08);
            if (c.muzzleFlash > 0) c.muzzleFlash = Math.max(0, c.muzzleFlash - 0.1);
            ctx.save();
            ctx.translate(c.x, c.y);
            ctx.scale(0.82, 0.82);
            c.drawCabinetTurret(ctx);
            ctx.restore();
        });
    },

    // ---------- 介面 ----------
    updateSeats() {
        const slots = this.seatSlots();
        ['L', 'R'].forEach(slot => {
            const el = document.getElementById(slot === 'L' ? 'seatLeft' : 'seatRight');
            if (!el) return;
            const seat = Object.keys(slots).map(Number).find(s => slots[s] === slot);
            const plate = el.querySelector('.seat-plate');
            if (seat === undefined) {
                el.classList.remove('seat-active');
                plate.textContent = this.isOnline() ? '等待加入' : '等待加入';
            } else {
                const p = this.players[seat] || {};
                el.classList.add('seat-active');
                plate.textContent = `P${seat + 1}  ${Utils.formatNumber(p.c || 0)}`;
            }
        });
        const badge = document.getElementById('roomBadge');
        if (badge) {
            badge.classList.toggle('hidden', !this.isOnline());
            const count = Object.keys(this.players).length || 1;
            badge.querySelector('#roomCode').textContent = this.code;
            badge.querySelector('#roomCount').textContent = `${count}/${this.MAX_PLAYERS}`;
            badge.querySelector('#roomSeat').textContent = `P${this.mySeat + 1}`;
        }
    },

    inviteLink() {
        const url = new URL(location.href);
        url.search = '';
        url.hash = '';
        url.searchParams.set('room', this.code);
        return url.toString();
    }
};
