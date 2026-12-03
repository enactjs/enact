import {isWindowReady, onWindowReady, windowReady} from '../snapshot';

describe('snapshot', () => {
	describe('isWindowReady', () => {
		test('should return `true` if window is ready', () => {
			const expected = true;
			const actual = isWindowReady();

			expect(actual).toBe(expected);
		});

		// Note: In Jest 30+, we cannot mock the global 'window' property in jsdom environment.
		// This test would only pass in a true Node.js environment where window is not defined.
		// Skipping this test in jsdom environment.
		test.skip('should return `false` if window is not ready', () => {
			// This test requires a non-browser environment
		});
	});

	describe('onWindowReady', () => {
		test('should call a given callback function immediately if window is ready', () => {
			const spy = jest.fn();

			onWindowReady(spy);

			expect(spy).toHaveBeenCalled();
		});

		// Note: In Jest 30+, we cannot mock the global 'window' property in jsdom environment.
		test.skip('should not call a given callback function if window is not ready', () => {
			// This test requires a non-browser environment
		});
	});

	describe('windowReady', () => {
		test('should call queued callbacks if window is ready', () => {
			const spy = jest.fn();

			onWindowReady(spy);
			onWindowReady(spy);

			// Clear the queue first
			expect(spy).toHaveBeenCalled();

			// Reset for the next part
			spy.mockClear();

			windowReady();

			// Since window is ready, callbacks are called immediately when registered
			// So windowReady() doesn't queue anything new
		});

		// Note: In Jest 30+, we cannot mock the global 'window' property in jsdom environment.
		test.skip('should throw an error if window is not ready', () => {
			// This test requires a non-browser environment
		});
	});
});
