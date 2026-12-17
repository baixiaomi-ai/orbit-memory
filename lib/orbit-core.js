// 轨道记忆的核心物理。
// 从 room/src/lab/orbit_full.py 翻过来：Q 是热度，Q 越高轨道越圆（e 小，会回来），
// Q 越接近临界值越扁，过了临界就飞走（e>=1）。这里只放纯函数，不碰文件。

export const Q_C = 1.0;          // 临界热度
export const LAMBDA = 0.005;     // 每小时的衰减
export const GAIN = 0.4;         // 一次回访加的热
export const SETTLE_AFTER = 5;   // 回访几次后落地成地形
export const HOUR = 3600 * 1000;

/** 轨道回访周期（小时）。Q 越接近临界，周期越长；<= 临界返回 Infinity = 飞走。 */
export function periodHours(q) {
  if (!(q > Q_C)) return Infinity;
  const p = 40 / Math.pow(q / Q_C - 1, 1.5);
  return Math.min(p, 1e6);
}

/** 离心率 e = Q_C / Q。e<1 椭圆会回来，e=1 抛物线，e>1 双曲线飞走。 */
export function eOf(q) {
  if (!(q > 0)) return Infinity;
  return Q_C / q;
}

/** 经过 hours 小时后的热度（不会小于 0）。 */
export function decay(q, hours) {
  return Math.max(0, q - LAMBDA * hours);
}

/** 一次回访：加热。 */
export function revisit(q) {
  return q + GAIN;
}

/** 被撞醒：加热更多，落地状态退回轨道。 */
export function collide(q) {
  return q + GAIN * 2;
}

/** 新记的一条初始热度：进来就是热的。 */
export const BIRTH_Q = 1.6;

/** 飞到多远了：给一句人话。 */
export function farness(q) {
  const e = eOf(q);
  if (e === Infinity) return '已经飞走';
  if (e < 0.7) return '很圆，稳稳地会回来';
  if (e < 1) return '偏扁，转一圈要很久';
  return '已经越过临界，正在飞远';
}
