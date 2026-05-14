// シンプルなAIボット
import * as THREE from 'three';

const SHOT_COOLDOWN = 0.28;
const PLAYER_SPEED = 6.5;
const ARENA_RADIUS = 14;

export class Bot {
  constructor(player, game) {
    this.p = player;
    this.game = game;
    this.targetIndex = -1;
    this.retargetTimer = 0;
    this.dodgeTimer = 0;
    this.wanderAngle = Math.random() * Math.PI * 2;
    // 難易度(0.6 ~ 1.0)
    this.skill = 0.65 + Math.random() * 0.3;
  }

  update(dt) {
    const me = this.p;
    if (!me.alive) return;

    this.retargetTimer -= dt;
    if (this.retargetTimer <= 0 || !this._validTarget()) {
      this._pickTarget();
      this.retargetTimer = 1.2 + Math.random() * 0.8;
    }
    const target = this.game.players[this.targetIndex];
    if (!target || !target.alive) {
      // 待機
      me.vel.x *= 0.7; me.vel.z *= 0.7;
      return;
    }

    const dx = target.pos.x - me.pos.x;
    const dz = target.pos.z - me.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    const nx = dx / dist, nz = dz / dist;

    // 向き(発射方向)
    me.facing.set(nx, nz).normalize();

    // 望ましい距離: 4 - 8
    let mvx = 0, mvz = 0;
    if (dist > 8) { mvx = nx; mvz = nz; }
    else if (dist < 4) { mvx = -nx; mvz = -nz; }
    else {
      // 横ストレイフ
      const sign = Math.sin(this.game.elapsed * 1.3 + me.index) > 0 ? 1 : -1;
      mvx = -nz * sign; mvz = nx * sign;
    }

    // アリーナ中心方向に補正(端に近いと中心へ)
    const distC = Math.hypot(me.pos.x, me.pos.z);
    if (distC > ARENA_RADIUS - 3.5) {
      const toCx = -me.pos.x / distC;
      const toCz = -me.pos.z / distC;
      mvx = mvx * 0.3 + toCx * 0.9;
      mvz = mvz * 0.3 + toCz * 0.9;
    }

    // 弾回避(近くの敵弾)
    let dodgeX = 0, dodgeZ = 0;
    for (const s of this.game.shots) {
      if (s.ownerIndex === me.index) continue;
      if (s.teamId !== null && s.teamId !== undefined && s.teamId === me.teamId) continue;
      const sdx = me.pos.x - s.pos.x;
      const sdz = me.pos.z - s.pos.z;
      const sd = Math.hypot(sdx, sdz);
      if (sd < 4) {
        // 弾の進行方向に垂直に逃げる
        const vlen = Math.hypot(s.vel.x, s.vel.z) || 1;
        const perpX = -s.vel.z / vlen;
        const perpZ = s.vel.x / vlen;
        const side = (sdx * perpX + sdz * perpZ) >= 0 ? 1 : -1;
        dodgeX += perpX * side * (4 - sd) * 0.5;
        dodgeZ += perpZ * side * (4 - sd) * 0.5;
      }
    }
    mvx += dodgeX;
    mvz += dodgeZ;

    const mlen = Math.hypot(mvx, mvz) || 1;
    mvx /= mlen; mvz /= mlen;

    me.vel.x = mvx * PLAYER_SPEED * this.skill;
    me.vel.z = mvz * PLAYER_SPEED * this.skill;

    // 攻撃
    if (me.shotCooldown <= 0 && dist < 14) {
      // 予測(簡易) - スキルで精度変動
      const aimNoise = (1 - this.skill) * 0.4;
      const aim = new THREE.Vector2(
        nx + (Math.random() - 0.5) * aimNoise,
        nz + (Math.random() - 0.5) * aimNoise
      ).normalize();
      // チャージ(たまに)
      if (Math.random() < 0.08 * this.skill && dist < 10) {
        this.game._fireShot(me, aim, 1.8, true, 0.7);
        me.shotCooldown = SHOT_COOLDOWN + 0.2;
      } else {
        this.game._fireShot(me, aim, 1.0);
        me.shotCooldown = SHOT_COOLDOWN + (1 - this.skill) * 0.3;
      }
    }

    // ダッシュ(弾近くで)
    if (me.dashCooldown <= 0 && (Math.abs(dodgeX) + Math.abs(dodgeZ) > 0.8) && Math.random() < 0.15) {
      const dlen = Math.hypot(dodgeX, dodgeZ) || 1;
      me.dashDir.set(dodgeX/dlen, 0, dodgeZ/dlen);
      me.dashTimer = 0.22;
      me.dashCooldown = 1.6;
    }
  }

  _validTarget() {
    const t = this.game.players[this.targetIndex];
    if (!t || !t.alive) return false;
    if (this.p.teamId !== null && this.p.teamId !== undefined && t.teamId === this.p.teamId) return false;
    return true;
  }

  _pickTarget() {
    const me = this.p;
    let best = -1, bestD = Infinity;
    for (const p of this.game.players) {
      if (p.index === me.index) continue;
      if (!p.alive) continue;
      if (me.teamId !== null && me.teamId !== undefined && p.teamId === me.teamId) continue;
      const d = Math.hypot(p.pos.x - me.pos.x, p.pos.z - me.pos.z);
      // 少しランダム
      const score = d + Math.random() * 4;
      if (score < bestD) { bestD = score; best = p.index; }
    }
    this.targetIndex = best;
  }
}
