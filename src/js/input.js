// 入力管理: タップ / ドラッグ / 長押し(チャージ) / スワイプ
// すべて画面のどこでも操作可能

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.activeId = null;
    this.startX = 0; this.startY = 0;
    this.startTime = 0;
    this.curX = 0; this.curY = 0;
    this.dragVec = null;      // {x, y} normalized [-1..1]
    this.isCharging = false;
    this.chargeStart = 0;
    this.chargeTime = 0;

    // 消費フラグ
    this._tapPending = false;
    this._swipePending = null;
    this._chargeReleasePending = null;

    this._onDown = this._onDown.bind(this);
    this._onMove = this._onMove.bind(this);
    this._onUp = this._onUp.bind(this);
    this._onCancel = this._onCancel.bind(this);

    canvas.addEventListener('pointerdown', this._onDown, { passive: false });
    canvas.addEventListener('pointermove', this._onMove, { passive: false });
    canvas.addEventListener('pointerup', this._onUp, { passive: false });
    canvas.addEventListener('pointercancel', this._onCancel, { passive: false });
    canvas.addEventListener('pointerleave', this._onCancel, { passive: false });
    // contextmenu無効
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  }

  // ドラッグ閾値 (px)
  static DRAG_THRESHOLD = 8;
  // ドラッグ正規化最大半径
  static DRAG_MAX = 80;
  // タップ判定 (ms / px)
  static TAP_MAX_TIME = 220;
  static TAP_MAX_DIST = 12;
  // スワイプ判定 (距離px / 時間ms)
  static SWIPE_MIN_DIST = 60;
  static SWIPE_MAX_TIME = 280;
  // 長押しチャージ判定
  static CHARGE_DELAY = 200; // ms以上停滞でチャージ開始

  _onDown(e) {
    e.preventDefault();
    if (this.activeId !== null) return;
    this.activeId = e.pointerId;
    this.startX = e.clientX; this.startY = e.clientY;
    this.curX = e.clientX; this.curY = e.clientY;
    this.startTime = performance.now();
    this.dragVec = null;
    this.isCharging = false;
    this.chargeTime = 0;
    this._isDragging = false;
    try { this.canvas.setPointerCapture(e.pointerId); } catch(_) {}
  }

  _onMove(e) {
    if (e.pointerId !== this.activeId) return;
    e.preventDefault();
    this.curX = e.clientX;
    this.curY = e.clientY;
    const dx = this.curX - this.startX;
    const dy = this.curY - this.startY;
    const dist = Math.hypot(dx, dy);
    if (dist > Input.DRAG_THRESHOLD) {
      this._isDragging = true;
      // ドラッグベクトル更新(正規化)
      const r = Math.min(1, dist / Input.DRAG_MAX);
      const ang = Math.atan2(dy, dx);
      this.dragVec = { x: Math.cos(ang) * r, y: Math.sin(ang) * r };
      // ドラッグ開始したらチャージはキャンセル
      this.isCharging = false;
      this.chargeTime = 0;
    }
  }

  _onUp(e) {
    if (e.pointerId !== this.activeId) return;
    e.preventDefault();
    const now = performance.now();
    const dur = now - this.startTime;
    const dx = this.curX - this.startX;
    const dy = this.curY - this.startY;
    const dist = Math.hypot(dx, dy);

    if (this.isCharging) {
      // チャージリリース: 0.2s以上のホールド
      this._chargeReleasePending = this.chargeTime;
    } else if (!this._isDragging && dur < Input.TAP_MAX_TIME && dist < Input.TAP_MAX_DIST) {
      // タップ
      this._tapPending = true;
    } else if (this._isDragging && dur < Input.SWIPE_MAX_TIME && dist > Input.SWIPE_MIN_DIST) {
      // スワイプ(高速)
      const ang = Math.atan2(dy, dx);
      this._swipePending = { x: Math.cos(ang), y: Math.sin(ang) };
    }

    this.activeId = null;
    this.dragVec = null;
    this.isCharging = false;
    this.chargeTime = 0;
    this._isDragging = false;
    try { this.canvas.releasePointerCapture(e.pointerId); } catch(_) {}
  }

  _onCancel(e) {
    if (e.pointerId !== this.activeId) return;
    this.activeId = null;
    this.dragVec = null;
    this.isCharging = false;
    this.chargeTime = 0;
    this._isDragging = false;
  }

  // ゲームループから呼ばれる: チャージ計測の更新
  // (このメソッドは呼ばずに、毎フレームchargeTimeを直接読む実装にしてもOK)
  // ここでは getter で都度計算する
  get chargeTime() {
    if (this.activeId !== null && !this._isDragging) {
      const dur = performance.now() - this.startTime;
      if (dur > Input.CHARGE_DELAY) {
        this.isCharging = true;
        return (dur - Input.CHARGE_DELAY) / 1000;
      }
    }
    return 0;
  }
  set chargeTime(_) { /* ignore */ }

  // 現在のドラッグベクトル(なければnull)
  getDrag() {
    return this.dragVec;
  }

  consumeTap() {
    if (this._tapPending) { this._tapPending = false; return true; }
    return false;
  }
  consumeSwipe() {
    if (this._swipePending) { const s = this._swipePending; this._swipePending = null; return s; }
    return null;
  }
  consumeChargeRelease() {
    if (this._chargeReleasePending !== null) {
      const t = this._chargeReleasePending;
      this._chargeReleasePending = null;
      return t;
    }
    return null;
  }

  dispose() {
    const c = this.canvas;
    c.removeEventListener('pointerdown', this._onDown);
    c.removeEventListener('pointermove', this._onMove);
    c.removeEventListener('pointerup', this._onUp);
    c.removeEventListener('pointercancel', this._onCancel);
    c.removeEventListener('pointerleave', this._onCancel);
  }
}
