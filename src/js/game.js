// Orbit Clash - ゲームコア(Three.js) - Cycle 2
import * as THREE from 'three';
import { Input } from './input.js';
import { Bot } from './bot.js';
import { audio } from './audio.js';

const ARENA_RADIUS = 14;
const MATCH_DURATION = 120; // 2分
const PLAYER_HP_MAX = 100;
const PLAYER_RADIUS = 0.55;
const PLAYER_SPEED = 6.8;
const DASH_SPEED = 20;
const DASH_DURATION = 0.22;
const DASH_COOLDOWN = 1.5;
const SHOT_SPEED = 19;
const SHOT_DMG = 12;
const CHARGE_DMG_MAX = 40;
const CHARGE_TIME_MAX = 1.1;
const SHOT_COOLDOWN = 0.26;
const RESPAWN_TIME = 2.5;
const EDGE_WARN_DIST = 2.2;   // この距離以内で警告表示

// プレイヤーカラー(ペーパー系・パステル)
const COLORS = [
  { c: 0xe8704a, name: '橙' },
  { c: 0x4a8fb8, name: '青' },
  { c: 0x6fae6a, name: '緑' },
  { c: 0xd4a843, name: '黄' },
  { c: 0xb75e8e, name: '桃' },
  { c: 0x7e6cc4, name: '紫' },
];

export class Game {
  constructor({ mode, playerName, onEnd }) {
    this.mode = mode;
    this.playerName = playerName;
    this.onEnd = onEnd;
    this.canvas = document.getElementById('canvas');

    this.players = [];
    this.shots = [];
    this.particles = [];
    this.killFeed = []; // {text, color, life}
    this.elapsed = 0;
    this.running = false;
    this.ended = false;
    this.cameraShake = 0;

    this._setupRenderer();
    this._setupScene();
    this._setupPlayers();
    this._setupInput();
    this._bindResize();
  }

  _setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: window.devicePixelRatio < 2,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.setClearColor(0xf5f1e8, 1);
    this.renderer.shadowMap.enabled = false;
  }

  _setupScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xf5f1e8, 28, 70);

    // カメラ(俯瞰)
    this.camera = new THREE.PerspectiveCamera(
      55, window.innerWidth / window.innerHeight, 0.1, 200
    );
    this.cameraBase = new THREE.Vector3(0, 22, 18);
    this.camera.position.copy(this.cameraBase);
    this.camera.lookAt(0, 0, 0);

    // 環境光
    const amb = new THREE.AmbientLight(0xffffff, 0.88);
    this.scene.add(amb);
    const dir = new THREE.DirectionalLight(0xfff4e0, 0.55);
    dir.position.set(8, 18, 6);
    this.scene.add(dir);

    // アリーナ(円盤)
    const arenaGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS, 0.8, 64);
    const arenaMat = new THREE.MeshLambertMaterial({ color: 0xfffdf6 });
    const arena = new THREE.Mesh(arenaGeo, arenaMat);
    arena.position.y = -0.4;
    this.scene.add(arena);

    // アリーナ外周のリング
    const ringGeo = new THREE.TorusGeometry(ARENA_RADIUS, 0.2, 8, 64);
    const ringMat = new THREE.MeshLambertMaterial({ color: 0xe8704a });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.02;
    this.scene.add(ring);

    // 危険ゾーン(外周)ハイライト用リング
    const dangerGeo = new THREE.RingGeometry(ARENA_RADIUS - EDGE_WARN_DIST, ARENA_RADIUS - 0.2, 64);
    const dangerMat = new THREE.MeshBasicMaterial({
      color: 0xe8704a, transparent: true, opacity: 0.0, side: THREE.DoubleSide,
    });
    this.dangerRing = new THREE.Mesh(dangerGeo, dangerMat);
    this.dangerRing.rotation.x = -Math.PI / 2;
    this.dangerRing.position.y = 0.03;
    this.scene.add(this.dangerRing);

    // 中央マーク(同心円パターン)
    const centerGeo = new THREE.CircleGeometry(2.5, 32);
    const centerMat = new THREE.MeshBasicMaterial({ color: 0xefe8d8, transparent: true, opacity: 0.75 });
    const center = new THREE.Mesh(centerGeo, centerMat);
    center.rotation.x = -Math.PI / 2;
    center.position.y = 0.01;
    this.scene.add(center);

    const centerGeo2 = new THREE.RingGeometry(5, 5.15, 64);
    const centerMat2 = new THREE.MeshBasicMaterial({ color: 0xefe8d8, transparent: true, opacity: 0.6 });
    const c2 = new THREE.Mesh(centerGeo2, centerMat2);
    c2.rotation.x = -Math.PI / 2;
    c2.position.y = 0.011;
    this.scene.add(c2);

    const centerGeo3 = new THREE.RingGeometry(10, 10.15, 64);
    const centerMat3 = new THREE.MeshBasicMaterial({ color: 0xefe8d8, transparent: true, opacity: 0.5 });
    const c3 = new THREE.Mesh(centerGeo3, centerMat3);
    c3.rotation.x = -Math.PI / 2;
    c3.position.y = 0.011;
    this.scene.add(c3);

    // 装飾用の柱(同心円)
    const pillarMat = new THREE.MeshLambertMaterial({ color: 0xe6dcc6 });
    const pillarMat2 = new THREE.MeshLambertMaterial({ color: 0xd4a843 });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const r = ARENA_RADIUS + 2.2;
      const pg = new THREE.CylinderGeometry(0.4, 0.55, 2.4, 8);
      const p = new THREE.Mesh(pg, pillarMat);
      p.position.set(Math.cos(ang) * r, 0.6, Math.sin(ang) * r);
      this.scene.add(p);
      // 上の球
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 12, 8), pillarMat2
      );
      ball.position.set(Math.cos(ang) * r, 2.0, Math.sin(ang) * r);
      this.scene.add(ball);
    }

    // 地面(アリーナ下)
    const groundGeo = new THREE.CircleGeometry(80, 32);
    const groundMat = new THREE.MeshBasicMaterial({ color: 0xe6dcc6 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -8;
    this.scene.add(ground);
  }

  _setupPlayers() {
    const layout = this._getLayout();
    this.teams = layout.teams;
    layout.spawns.forEach((spawn, i) => {
      const colorDef = COLORS[i % COLORS.length];
      const isPlayer = i === 0;
      const teamId = this.teams ? this.teams[i] : null;
      const player = this._createPlayer({
        name: isPlayer ? this.playerName : this._botName(i),
        color: colorDef.c,
        spawn,
        isPlayer,
        teamId,
        index: i,
      });
      this.players.push(player);
    });
    this.localPlayer = this.players[0];

    this.bots = [];
    for (let i = 1; i < this.players.length; i++) {
      this.bots.push(new Bot(this.players[i], this));
    }
  }

  _getLayout() {
    if (this.mode === '1v1') {
      return {
        teams: null,
        spawns: [
          new THREE.Vector3(-8, 0, 0),
          new THREE.Vector3(8, 0, 0),
        ],
      };
    }
    if (this.mode === 'ffa6') {
      const spawns = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        spawns.push(new THREE.Vector3(Math.cos(a) * 9, 0, Math.sin(a) * 9));
      }
      return { teams: null, spawns };
    }
    if (this.mode === '3v3') {
      const spawns = [];
      const teams = [];
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i - 1) * 0.45;
        spawns.push(new THREE.Vector3(Math.cos(a) * 10, 0, Math.sin(a) * 10));
        teams.push(0);
      }
      for (let i = 0; i < 3; i++) {
        const a = Math.PI / 2 + (i - 1) * 0.45;
        spawns.push(new THREE.Vector3(Math.cos(a) * 10, 0, Math.sin(a) * 10));
        teams.push(1);
      }
      return { teams, spawns };
    }
  }

  _botName(i) {
    const names = ['BOLT', 'NOVA', 'ZARA', 'KAI', 'RYU', 'MIA', 'JIN', 'ECHO'];
    return names[(i - 1) % names.length];
  }

  _createPlayer({ name, color, spawn, isPlayer, teamId, index }) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color });
    // インデックスに応じて少し形を変えて個性付け
    const variants = [
      { bodyGeo: new THREE.SphereGeometry(0.55, 14, 10), scaleY: 1.15 },
      { bodyGeo: new THREE.BoxGeometry(0.9, 1.1, 0.9), scaleY: 1.0 },
      { bodyGeo: new THREE.ConeGeometry(0.6, 1.2, 6), scaleY: 1.0 },
      { bodyGeo: new THREE.OctahedronGeometry(0.7, 0), scaleY: 1.0 },
      { bodyGeo: new THREE.CylinderGeometry(0.5, 0.55, 1.1, 10), scaleY: 1.0 },
      { bodyGeo: new THREE.DodecahedronGeometry(0.65), scaleY: 1.0 },
    ];
    const v = variants[index % variants.length];
    const body = new THREE.Mesh(v.bodyGeo, bodyMat);
    body.position.y = 0.6;
    body.scale.y = v.scaleY;
    group.add(body);
    // 頭(マーカー)
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.35, 0.35),
      new THREE.MeshLambertMaterial({ color: 0xfffdf6 })
    );
    head.position.y = 1.3;
    group.add(head);
    // 砲口(向き表示)
    const cannon = new THREE.Mesh(
      new THREE.ConeGeometry(0.15, 0.5, 6),
      new THREE.MeshLambertMaterial({ color: 0x2d2a26 })
    );
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(0, 0.65, 0.7);
    group.add(cannon);

    // 足元リング
    const ringGeo = new THREE.RingGeometry(0.6, 0.78, 24);
    const ringColor = (teamId !== null && teamId !== undefined)
      ? (teamId === 0 ? 0xe8704a : 0x4a8fb8)
      : color;
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    group.add(ring);

    // チャージリング(初期非表示)
    const chRingGeo = new THREE.RingGeometry(0.9, 1.05, 24);
    const chRingMat = new THREE.MeshBasicMaterial({
      color: 0xd4a843, transparent: true, opacity: 0.0, side: THREE.DoubleSide,
    });
    const chRing = new THREE.Mesh(chRingGeo, chRingMat);
    chRing.rotation.x = -Math.PI / 2;
    chRing.position.y = 0.04;
    group.add(chRing);

    // プレイヤー識別矢印
    let arrow = null;
    if (isPlayer) {
      arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.5, 4),
        new THREE.MeshBasicMaterial({ color: 0x2d2a26 })
      );
      arrow.position.y = 1.95;
      arrow.rotation.x = Math.PI;
      group.add(arrow);
    }

    group.position.copy(spawn);
    this.scene.add(group);

    return {
      mesh: group,
      bodyMesh: body,
      headMesh: head,
      cannonMesh: cannon,
      chRing,
      arrow,
      name,
      color,
      teamId,
      index,
      isPlayer,
      hp: PLAYER_HP_MAX,
      pos: spawn.clone(),
      vel: new THREE.Vector3(),
      facing: new THREE.Vector2(1, 0),
      alive: true,
      respawnAt: 0,
      spawn: spawn.clone(),
      shotCooldown: 0,
      dashCooldown: 0,
      dashTimer: 0,
      dashDir: new THREE.Vector3(),
      score: 0,
      deaths: 0,
      lastHitBy: null,
      lastHitByTime: 0,
    };
  }

  _setupInput() {
    this.input = new Input(this.canvas);
  }

  _bindResize() {
    this._onResize = () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
  }

  async start() {
    this.elapsed = 0;
    this.ended = false;
    this._showHint('ドラッグで移動 / タップで攻撃 / 長押しでチャージ');
    setTimeout(() => this._hideHint(), 3500);
    await this._countdown();
    this.running = true;
    this._lastTime = performance.now();
    this._loop();
  }

  async _countdown() {
    const cd = document.getElementById('countdown');
    const num = document.getElementById('cdNum');
    cd.classList.remove('hidden');
    for (let i = 3; i >= 1; i--) {
      num.textContent = i;
      num.style.animation = 'none';
      void num.offsetWidth;
      num.style.animation = '';
      audio.countdown(i);
      await new Promise(r => setTimeout(r, 700));
    }
    num.textContent = 'GO!';
    audio.countdown(0);
    await new Promise(r => setTimeout(r, 500));
    cd.classList.add('hidden');
  }

  _showHint(t) {
    const h = document.getElementById('hint');
    h.textContent = t;
    h.classList.add('visible');
  }
  _hideHint() { document.getElementById('hint').classList.remove('visible'); }

  _loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this._lastTime) / 1000);
    this._lastTime = now;

    if (this.running) {
      this._update(dt);
    }
    this._render();
    this._raf = requestAnimationFrame(this._loop);
  };

  _update(dt) {
    this.elapsed += dt;

    const remain = Math.max(0, MATCH_DURATION - this.elapsed);
    document.getElementById('timer').textContent = this._fmtTime(remain);

    this._applyLocalInput(dt);
    for (const bot of this.bots) bot.update(dt);
    for (const p of this.players) this._updatePlayer(p, dt);
    this._updateShots(dt);
    this._updateParticles(dt);
    this._updateKillFeed(dt);
    this._updateDangerRing();
    this._updateCamera(dt);
    this._updateHUD();

    if (this.elapsed >= MATCH_DURATION) {
      this._end();
    }
  }

  _applyLocalInput(dt) {
    const p = this.localPlayer;
    if (!p.alive) {
      this.input.consumeTap();
      this.input.consumeSwipe();
      this.input.consumeChargeRelease();
      return;
    }

    const drag = this.input.getDrag();
    if (drag) {
      const mv = new THREE.Vector3(drag.x, 0, drag.y);
      const mag = Math.min(1, mv.length());
      if (mag > 0.04) {
        mv.normalize().multiplyScalar(mag);
        // よりレスポンシブに(慣性減らす)
        const lerp = 0.4;
        p.vel.x = p.vel.x * (1 - lerp) + mv.x * PLAYER_SPEED * lerp / dt * dt;
        p.vel.z = p.vel.z * (1 - lerp) + mv.z * PLAYER_SPEED * lerp / dt * dt;
        // 直接代入のほうがフィット感あり
        p.vel.x = mv.x * PLAYER_SPEED;
        p.vel.z = mv.z * PLAYER_SPEED;
        p.facing.set(mv.x, mv.z).normalize();
      } else {
        p.vel.x *= 0.6; p.vel.z *= 0.6;
      }
    } else {
      p.vel.x *= 0.65; p.vel.z *= 0.65;
    }

    const swipe = this.input.consumeSwipe();
    if (swipe && p.dashCooldown <= 0) {
      const dir = new THREE.Vector3(swipe.x, 0, swipe.y).normalize();
      p.dashDir.copy(dir);
      p.dashTimer = DASH_DURATION;
      p.dashCooldown = DASH_COOLDOWN;
      // 向きも合わせる
      p.facing.set(dir.x, dir.z).normalize();
      audio.dash();
    }

    const tap = this.input.consumeTap();
    if (tap && p.shotCooldown <= 0) {
      this._fireShot(p, p.facing, 1.0);
      p.shotCooldown = SHOT_COOLDOWN;
      audio.shot();
    }

    const charged = this.input.consumeChargeRelease();
    if (charged && p.shotCooldown <= 0) {
      const power = Math.min(1, charged / CHARGE_TIME_MAX);
      if (power > 0.2) {
        this._fireShot(p, p.facing, 1 + power * 2.2, true, power);
        p.shotCooldown = SHOT_COOLDOWN + 0.15;
        this.cameraShake = Math.max(this.cameraShake, 0.15 * power);
        audio.chargeShot();
      }
    }



    // チャージ中エフェクト
    const chT = this.input.chargeTime;
    const chPower = Math.min(1, chT / CHARGE_TIME_MAX);
    if (p.chRing) {
      p.chRing.material.opacity = chPower * 0.85;
      const s = 1 + chPower * 0.3;
      p.chRing.scale.set(s, s, s);
    }
  }

  _updatePlayer(p, dt) {
    if (!p.alive) {
      if (this.elapsed >= p.respawnAt) {
        p.alive = true;
        p.hp = PLAYER_HP_MAX;
        // 中央寄りで安全な位置にリスポーン
        const a = Math.random() * Math.PI * 2;
        const r = 4 + Math.random() * 3;
        p.pos.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        p.vel.set(0, 0, 0);
        p.mesh.visible = true;
        p.mesh.position.copy(p.pos);
        this._spawnParticles(p.pos.clone().setY(0.5), p.color, 10);
        if (p.isPlayer) audio.respawn();
      }
      return;
    }

    p.shotCooldown = Math.max(0, p.shotCooldown - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);

    if (p.dashTimer > 0) {
      p.pos.x += p.dashDir.x * DASH_SPEED * dt;
      p.pos.z += p.dashDir.z * DASH_SPEED * dt;
      p.dashTimer -= dt;
      if (Math.random() < 0.7) {
        this._spawnParticle(p.pos.clone().setY(0.5), p.color, 0.45);
      }
    } else {
      p.pos.x += p.vel.x * dt;
      p.pos.z += p.vel.z * dt;
    }

    // 落下チェック
    const distFromCenter = Math.hypot(p.pos.x, p.pos.z);
    if (distFromCenter > ARENA_RADIUS - 0.25) {
      // 端をすり抜けたら落下死
      this._knockOut(p, p.lastHitBy, 'ringout');
    }

    p.mesh.position.set(p.pos.x, 0, p.pos.z);
    if (p.facing.lengthSq() > 0.001) {
      const angle = Math.atan2(p.facing.x, p.facing.y);
      p.mesh.rotation.y = angle;
    }
    p.bodyMesh.position.y = 0.55 + Math.sin(this.elapsed * 4 + p.index) * 0.05;
  }

  _fireShot(p, facing, sizeScale = 1, charged = false, power = 0) {
    const geo = new THREE.SphereGeometry(0.18 * sizeScale, 10, 8);
    // チャージ弾は黄色＋大きい / 通常弾はオーナーカラーをベースに白縁取り
    const mat = new THREE.MeshBasicMaterial({ color: charged ? 0xd4a843 : p.color });
    const mesh = new THREE.Mesh(geo, mat);
    // 弾の縁(別メッシュ): 識別性向上
    const haloGeo = new THREE.SphereGeometry(0.22 * sizeScale, 10, 8);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfffdf6, transparent: true, opacity: 0.35, depthWrite: false,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    mesh.add(halo);

    mesh.position.set(p.pos.x, 0.7, p.pos.z);
    this.scene.add(mesh);
    const dir = new THREE.Vector3(facing.x, 0, facing.y).normalize();
    this.shots.push({
      mesh,
      pos: mesh.position.clone(),
      vel: dir.multiplyScalar(SHOT_SPEED * (charged ? 1.15 : 1)),
      ownerIndex: p.index,
      teamId: p.teamId,
      dmg: charged ? SHOT_DMG + (CHARGE_DMG_MAX - SHOT_DMG) * power : SHOT_DMG,
      knockback: charged ? 9 + power * 14 : 4,
      life: 1.6,
      charged,
      radius: 0.18 * sizeScale,
    });

    // マズルフラッシュ
    if (charged) {
      this._spawnParticles(p.pos.clone().setY(0.7), 0xd4a843, 4);
    }
  }

  _updateShots(dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.pos.addScaledVector(s.vel, dt);
      s.mesh.position.copy(s.pos);
      s.life -= dt;

      let hit = false;
      for (const p of this.players) {
        if (!p.alive) continue;
        if (p.index === s.ownerIndex) continue;
        if (s.teamId !== null && s.teamId !== undefined && p.teamId === s.teamId) continue;
        const dx = p.pos.x - s.pos.x;
        const dz = p.pos.z - s.pos.z;
        const d2 = dx*dx + dz*dz;
        const r = PLAYER_RADIUS + s.radius;
        if (d2 < r*r) {
          this._applyHit(p, s, dx, dz);
          hit = true;
          break;
        }
      }
      const distC = Math.hypot(s.pos.x, s.pos.z);
      if (hit || s.life <= 0 || distC > ARENA_RADIUS + 4) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh.material.dispose();
        // halo
        s.mesh.children.forEach(c => {
          if (c.geometry) c.geometry.dispose();
          if (c.material) c.material.dispose();
        });
        this.shots.splice(i, 1);
      }
    }
  }

  _applyHit(p, s, dx, dz) {
    p.hp -= s.dmg;
    p.lastHitBy = s.ownerIndex;
    p.lastHitByTime = this.elapsed;
    const sd = new THREE.Vector3(s.vel.x, 0, s.vel.z).normalize();
    p.pos.x += sd.x * s.knockback * 0.05;
    p.pos.z += sd.z * s.knockback * 0.05;
    p.vel.x += sd.x * s.knockback;
    p.vel.z += sd.z * s.knockback;

    this._spawnParticles(p.pos.clone().setY(0.7), p.color, s.charged ? 12 : 6);

    if (p.isPlayer) {
      this._damageFlash();
      this.cameraShake = Math.max(this.cameraShake, 0.12 + (s.charged ? 0.1 : 0));
      audio.hitMe();
    } else if (this.players[s.ownerIndex] && this.players[s.ownerIndex].isPlayer) {
      // 自分が当てた
      this.cameraShake = Math.max(this.cameraShake, 0.04);
      audio.hit();
      this._showHitMarker();
    }

    if (p.hp <= 0) {
      this._knockOut(p, s.ownerIndex);
    }
  }

  _showHitMarker() {
    const el = document.getElementById('hitMarker');
    if (!el) return;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  _knockOut(p, killerIndex, cause) {
    if (!p.alive) return;
    p.alive = false;
    p.mesh.visible = false;
    p.respawnAt = this.elapsed + RESPAWN_TIME;
    p.deaths++;
    this._spawnParticles(p.pos.clone().setY(0.6), p.color, 20);
    audio.ko();
    if (p.isPlayer) this.cameraShake = Math.max(this.cameraShake, 0.35);

    let killer = null;
    if (killerIndex !== null && killerIndex !== undefined && killerIndex !== p.index) {
      killer = this.players[killerIndex];
      if (killer && (this.teams === null || killer.teamId !== p.teamId)) {
        // 落下キルはやや特殊だが、最後にヒットしたのが3秒以内なら加点
        if (cause === 'ringout' && (this.elapsed - p.lastHitByTime) > 3) {
          // 自爆扱い
          killer = null;
        } else {
          killer.score += 1;
        }
      }
    }
    this._pushKillFeed(killer, p, cause);
  }

  _pushKillFeed(killer, victim, cause) {
    let text;
    if (!killer) {
      text = `💀 ${victim.name} 自爆`;
    } else if (cause === 'ringout') {
      text = `${killer.name} ➤➤ ${victim.name} 突き落とし`;
    } else {
      text = `${killer.name} ➤ ${victim.name}`;
    }
    const isMine = killer && killer.isPlayer;
    const onMe = victim.isPlayer;
    this.killFeed.push({
      text, life: 3.5, max: 3.5,
      isMine, onMe,
    });
    if (this.killFeed.length > 5) this.killFeed.shift();
  }

  _updateKillFeed(dt) {
    for (let i = this.killFeed.length - 1; i >= 0; i--) {
      this.killFeed[i].life -= dt;
      if (this.killFeed[i].life <= 0) this.killFeed.splice(i, 1);
    }
    const el = document.getElementById('killFeed');
    if (el) {
      el.innerHTML = this.killFeed.map(k => {
        const cls = k.isMine ? 'kf-mine' : (k.onMe ? 'kf-me' : '');
        const op = Math.min(1, k.life / 0.6);
        return `<div class="kf-row ${cls}" style="opacity:${op}">${k.text}</div>`;
      }).join('');
    }
  }

  _updateDangerRing() {
    // ローカルが端に近づいたら警告ringを強調
    const p = this.localPlayer;
    if (!p.alive) {
      this.dangerRing.material.opacity = 0;
      return;
    }
    const d = Math.hypot(p.pos.x, p.pos.z);
    const tEdge = (d - (ARENA_RADIUS - EDGE_WARN_DIST)) / EDGE_WARN_DIST;
    const alpha = Math.max(0, Math.min(1, tEdge));
    // パルス
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 8);
    this.dangerRing.material.opacity = alpha * (0.25 + 0.25 * pulse);
  }

  _updateCamera(dt) {
    if (this.cameraShake > 0) {
      const s = this.cameraShake;
      this.camera.position.set(
        this.cameraBase.x + (Math.random() - 0.5) * s,
        this.cameraBase.y + (Math.random() - 0.5) * s,
        this.cameraBase.z + (Math.random() - 0.5) * s,
      );
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
      this.camera.lookAt(0, 0, 0);
    } else if (this.camera.position.distanceToSquared(this.cameraBase) > 0.0001) {
      this.camera.position.copy(this.cameraBase);
      this.camera.lookAt(0, 0, 0);
    }
  }

  _spawnParticle(pos, color, life = 0.6) {
    const geo = new THREE.SphereGeometry(0.12, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    this.scene.add(m);
    this.particles.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random()-0.5)*3, Math.random()*2+1, (Math.random()-0.5)*3),
      life,
      maxLife: life,
    });
  }
  _spawnParticles(pos, color, n) {
    for (let i = 0; i < n; i++) this._spawnParticle(pos, color, 0.4 + Math.random()*0.5);
  }
  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y -= 6 * dt;
      p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  _damageFlash() {
    let f = document.querySelector('.dmg-flash');
    if (!f) {
      f = document.createElement('div');
      f.className = 'dmg-flash';
      document.getElementById('game').appendChild(f);
    }
    f.classList.remove('show');
    void f.offsetWidth;
    f.classList.add('show');
  }

  _updateHUD() {
    const p = this.localPlayer;
    const hpPct = p.alive ? (p.hp / PLAYER_HP_MAX) * 100 : 0;
    document.getElementById('hpFill').style.width = hpPct + '%';
    const chPct = (this.input.chargeTime / CHARGE_TIME_MAX) * 100;
    document.getElementById('chFill').style.width = Math.min(100, chPct) + '%';
    const dcd = document.getElementById('dashCD');
    if (!p.alive) {
      dcd.classList.add('cooldown');
      dcd.textContent = `RESPAWN ${Math.max(0, p.respawnAt - this.elapsed).toFixed(1)}s`;
    } else if (p.dashCooldown > 0) {
      dcd.classList.add('cooldown');
      dcd.textContent = `DASH ${p.dashCooldown.toFixed(1)}s`;
    } else {
      dcd.classList.remove('cooldown');
      dcd.textContent = 'DASH READY';
    }
    this._renderScoreboard();
  }

  _renderScoreboard() {
    const el = document.getElementById('scoreBoard');
    if (this.teams !== null) {
      const sums = [0,0];
      this.players.forEach(pl => sums[pl.teamId] += pl.score);
      const myTeam = this.localPlayer.teamId;
      el.innerHTML = `
        <div class="score-row team ${myTeam === 0 ? 'mine' : ''}"><span class="nm"><span class="dot" style="background:#e8704a"></span>TEAM A</span><span class="sc">${sums[0]}</span></div>
        <div class="score-row team ${myTeam === 1 ? 'mine' : ''}"><span class="nm"><span class="dot" style="background:#4a8fb8"></span>TEAM B</span><span class="sc">${sums[1]}</span></div>
      `;
    } else {
      const sorted = [...this.players].sort((a,b) => b.score - a.score).slice(0, 4);
      el.innerHTML = sorted.map(p => {
        const hex = '#' + p.color.toString(16).padStart(6,'0');
        const me = p.isPlayer ? ' mine' : '';
        return `<div class="score-row${me}"><span class="nm"><span class="dot" style="background:${hex}"></span>${p.name}</span><span class="sc">${p.score}</span></div>`;
      }).join('');
    }
  }

  _fmtTime(s) {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2,'0')}`;
  }

  _end() {
    if (this.ended) return;
    this.ended = true;
    this.running = false;

    let outcome = 'draw';
    const scoreboard = [];

    if (this.teams !== null) {
      const sums = [0, 0];
      this.players.forEach(p => sums[p.teamId] += p.score);
      scoreboard.push({ name: 'TEAM A', score: sums[0], color: '#e8704a', team: true });
      scoreboard.push({ name: 'TEAM B', score: sums[1], color: '#4a8fb8', team: true });
      const myTeam = this.localPlayer.teamId;
      const enemy = 1 - myTeam;
      if (sums[myTeam] > sums[enemy]) outcome = 'win';
      else if (sums[myTeam] < sums[enemy]) outcome = 'lose';
    } else {
      const sorted = [...this.players].sort((a,b) => b.score - a.score);
      sorted.forEach(p => {
        scoreboard.push({
          name: p.name + (p.isPlayer ? ' (YOU)' : ''),
          score: p.score,
          color: '#' + p.color.toString(16).padStart(6,'0'),
        });
      });
      const top = sorted[0].score;
      if (this.localPlayer.score === top && sorted.filter(p => p.score === top).length === 1) outcome = 'win';
      else if (this.localPlayer.score < top) outcome = 'lose';
    }

    if (outcome === 'win') audio.win();
    else if (outcome === 'lose') audio.lose();

    if (this.onEnd) this.onEnd({ outcome, scoreboard });
  }

  _render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    if (this.input) this.input.dispose();
    this.scene.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    });
    this.renderer.dispose();
  }
}
