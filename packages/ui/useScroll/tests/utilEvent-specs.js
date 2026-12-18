import utilEvent from '../utilEvent';

describe('utilEvent', () => {
	test('should listen on the node held by a ref until removed', () => {
		const node = document.createElement('div');
		const handler = jest.fn();
		const keydown = utilEvent('keydown');

		keydown.addEventListener({current: node}, handler);
		node.dispatchEvent(new Event('keydown'));
		keydown.removeEventListener({current: node}, handler);
		node.dispatchEvent(new Event('keydown'));

		expect(handler).toHaveBeenCalledTimes(1);
	});

	test('should listen on a node passed directly until removed', () => {
		const node = document.createElement('div');
		const handler = jest.fn();
		const wheel = utilEvent('wheel');

		wheel.addEventListener(node, handler);
		node.dispatchEvent(new Event('wheel'));
		wheel.removeEventListener(node, handler);
		node.dispatchEvent(new Event('wheel'));

		expect(handler).toHaveBeenCalledTimes(1);
	});

	test('should listen on the window until removed', () => {
		const handler = jest.fn();
		const resize = utilEvent('resize');

		resize.addEventListener(window, handler);
		window.dispatchEvent(new Event('resize'));
		resize.removeEventListener(window, handler);
		window.dispatchEvent(new Event('resize'));

		expect(handler).toHaveBeenCalledTimes(1);
	});

	test('should ignore a missing ref', () => {
		const scroll = utilEvent('scroll');

		expect(() => {
			scroll.addEventListener(null, jest.fn());
			scroll.removeEventListener(null, jest.fn());
		}).not.toThrow();
	});

	describe('scrollend', () => {
		const hadScrollEnd = 'onscrollend' in window;

		afterEach(() => {
			if (hadScrollEnd) {
				window.onscrollend = null;
			} else {
				delete window.onscrollend;
			}
		});

		test('should not listen for scrollend when the browser does not support it', () => {
			delete window.onscrollend;
			const node = document.createElement('div');
			const handler = jest.fn();
			const spy = jest.spyOn(node, 'addEventListener');

			utilEvent('scrollend').addEventListener(node, handler);
			utilEvent('scrollend').removeEventListener(node, handler);

			expect(spy).not.toHaveBeenCalled();
		});

		test('should listen for scrollend when the browser supports it', () => {
			window.onscrollend = null;
			const node = document.createElement('div');
			const handler = jest.fn();

			utilEvent('scrollend').addEventListener(node, handler);
			node.dispatchEvent(new Event('scrollend'));
			utilEvent('scrollend').removeEventListener(node, handler);
			node.dispatchEvent(new Event('scrollend'));

			expect(handler).toHaveBeenCalledTimes(1);
		});
	});
});
