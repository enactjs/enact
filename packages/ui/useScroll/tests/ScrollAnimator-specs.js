import ScrollAnimator from '../ScrollAnimator';

describe('ScrollAnimator', () => {
	describe('timing functions', () => {
		const types = ['linear', 'ease-in', 'ease-out', 'ease-out-cubic', 'ease-in-out'];

		test.each(types)('should start at the source and end at the target with "%s"', (type) => {
			const {timingFunction} = new ScrollAnimator(type);

			expect(timingFunction(100, 300, 1000, 0)).toBeCloseTo(100);
			expect(timingFunction(100, 300, 1000, 1000)).toBeCloseTo(300);
		});

		test('should use "ease-out-cubic" when no type is given', () => {
			const animator = new ScrollAnimator();

			expect(animator.timingFunction).toBe(new ScrollAnimator('ease-out-cubic').timingFunction);
		});

		test('should accelerate with "ease-in" and decelerate with "ease-out"', () => {
			const linear = new ScrollAnimator('linear').timingFunction(0, 100, 1000, 250);
			const easeIn = new ScrollAnimator('ease-in').timingFunction(0, 100, 1000, 250);
			const easeOut = new ScrollAnimator('ease-out').timingFunction(0, 100, 1000, 250);

			expect(linear).toBeCloseTo(25);
			expect(easeIn).toBeLessThan(linear);
			expect(easeOut).toBeGreaterThan(linear);
		});

		test('should be halfway at half the duration with "ease-in-out"', () => {
			const {timingFunction} = new ScrollAnimator('ease-in-out');

			expect(timingFunction(0, 100, 1000, 500)).toBeCloseTo(50);
			expect(timingFunction(0, 100, 1000, 250)).toBeLessThan(25);
			expect(timingFunction(0, 100, 1000, 750)).toBeGreaterThan(75);
		});

		test('should move linearly with "ease-out-cubic" while a key is held', () => {
			const {timingFunction} = new ScrollAnimator('ease-out-cubic');

			expect(timingFunction(0, 100, 1000, 250, true)).toBeCloseTo(25);
			expect(timingFunction(0, 100, 1000, 250, false)).toBeGreaterThan(25);
		});
	});

	describe('simulate', () => {
		test('should travel farther and longer for a faster flick', () => {
			const animator = new ScrollAnimator();
			const slow = animator.simulate(0, 0, 0, 1);
			const fast = animator.simulate(0, 0, 0, 3);

			expect(fast.targetY).toBeGreaterThan(slow.targetY);
			expect(fast.duration).toBeGreaterThan(slow.duration);
			expect(slow.targetX).toBe(0);
		});

		test('should cap the flick velocity', () => {
			const animator = new ScrollAnimator();

			expect(animator.simulate(0, 0, -100, 0)).toEqual(animator.simulate(0, 0, -1000, 0));
		});
	});

	describe('animate', () => {
		const realRaf = window.requestAnimationFrame;
		const realCancel = window.cancelAnimationFrame;
		const realNow = performance.now;
		let frame;
		let now;

		beforeEach(() => {
			now = 1000;
			frame = null;
			performance.now = () => now;
			window.requestAnimationFrame = jest.fn((callback) => {
				frame = callback;
				return 7;
			});
			window.cancelAnimationFrame = jest.fn();
		});

		afterEach(() => {
			performance.now = realNow;
			window.requestAnimationFrame = realRaf;
			window.cancelAnimationFrame = realCancel;
		});

		test('should pass the elapsed time to the callback on each frame until stopped', () => {
			const animator = new ScrollAnimator();
			const callback = jest.fn();

			animator.animate(callback);
			now = 1040;
			frame();

			expect(callback).toHaveBeenCalledWith(40);
			expect(animator.isAnimating()).toBe(true);

			animator.stop();

			expect(window.cancelAnimationFrame).toHaveBeenCalledWith(7);
			expect(animator.isAnimating()).toBe(false);
		});

		test('should not cancel a frame when it is not animating', () => {
			const animator = new ScrollAnimator();

			animator.stop();

			expect(window.cancelAnimationFrame).not.toHaveBeenCalled();
		});
	});
});
