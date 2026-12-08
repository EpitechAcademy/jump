/**
 * EpiDuck's blinks, wherever he stands long enough to need them: the header
 * and his invitation. Every few seconds, sometimes twice, at random: nothing
 * about it is rendered on the server. Asked for less motion, he keeps his eyes
 * open.
 */
import { prefersReducedMotion } from 'svelte/motion';

const rand = (min: number, max: number) => min + Math.random() * (max - min);

export class Blink {
  /** His lids are down. */
  shut = $state(false);

  /** Starts blinking; hands back what stops it, eyes open. */
  start(): () => void {
    let timer: ReturnType<typeof setTimeout>;
    const after = (ms: number, then: () => void) => {
      timer = setTimeout(then, ms);
    };
    const lids = (ms: number, then: () => void) => {
      this.shut = true;
      after(ms, () => {
        this.shut = false;
        then();
      });
    };
    const rest = () =>
      after(rand(2500, 6000), () => {
        if (prefersReducedMotion.current) return rest();
        lids(130, () => {
          if (Math.random() < 0.2) after(160, () => lids(110, rest));
          else rest();
        });
      });
    rest();
    return () => {
      clearTimeout(timer);
      this.shut = false;
    };
  }
}
