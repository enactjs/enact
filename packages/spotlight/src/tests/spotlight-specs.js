import {
	configureContainer,
	configureDefaults,
	containerAttribute,
	removeAllContainers,
	rootContainerId,
	setLastContainer
} from '../container';
import Spotlight from '../spotlight';

import {
	container,
	join,
	node,
	someNodes,
	someSpottables,
	spottable,
	testScenario
} from './utils';

const nonSpottable = () => node({className: 'other'});
const navigationNodes = (index) => spottable({id: `navigation-${index}`, tabIndex: -1});

const KEY_CODES = {
	UP: 38,
	DOWN: 40
};

const scenarios = {
	complexTree: join(
		spottable({'data-spotlight-id': 's1'}),
		spottable(nonSpottable()),
		container({[containerAttribute]: 'first-container', children: join(
			someSpottables(2),
			container({[containerAttribute]: 'second-container', children: join(
				spottable({id: 'secondContainerFirstSpottable'}),
				someSpottables(2),
				container({
					[containerAttribute]: 'third-container',
					'data-spotlight-container-disabled': true,
					children: join(
						someSpottables(4),
						node({id: 'child-of-third'})
					)
				})
			)})
		)})
	),
	navigationTree: join(
		container({[containerAttribute]: 'main-container', children: join(
			someNodes(navigationNodes, 5)
		)})
	)
};

const setupContainers = () => {
	Spotlight.setPointerMode(false);
	configureDefaults({
		selector: '.spottable'
	});
	configureContainer(rootContainerId);
	setLastContainer(rootContainerId);
};

const teardownContainers = () => {
	// clean up any containers we create for safe tests
	removeAllContainers();
};

const mockFocus = (n) => {
	const fn = jest.fn().mockImplementation(() => true);
	Object.defineProperty(n, 'focus', {
		get: () => fn
	});

	return fn;
};

const dispatch = (type, keyCode = KEY_CODES.DOWN) => {
	const keyboardEvent = new window.KeyboardEvent(type, {keyCode, cancelable: true});
	window.dispatchEvent(keyboardEvent);

	return keyboardEvent;
};

const setRect = (el, top, left = 0) => {
	el.getBoundingClientRect = () => ({
		top,
		left,
		width: 10,
		height: 10,
		right: left + 10,
		bottom: top + 10
	});
};

const navigationScenario = (callback) => testScenario(
	scenarios.navigationTree,
	(root) => {
		configureContainer('main-container');
		root.querySelectorAll('.spottable').forEach((el, index) => setRect(el, index * 20));
		callback(root);
	}
);

describe('Spotlight', () => {
	describe('#focus', () => {
		beforeEach(setupContainers);
		afterEach(teardownContainers);

		test('should focus spottable by id', testScenario(
			scenarios.complexTree,
			(root) => {
				const fn = mockFocus(root.querySelector('[data-spotlight-id="s1"]'));
				Spotlight.focus('s1');

				expect(fn).toHaveBeenCalled();
			}
		));

		test('should focus container by id', testScenario(
			scenarios.complexTree,
			(root) => {
				configureContainer('first-container');

				const fn = mockFocus(root.querySelector('[data-spotlight-id="first-container"] > .spottable'));
				Spotlight.focus('first-container');

				expect(fn).toHaveBeenCalled();
			}
		));

		test('should focus spottable by node', testScenario(
			scenarios.complexTree,
			(root) => {
				const n = root.querySelector('[data-spotlight-id="s1"]');
				const fn = mockFocus(n);
				Spotlight.focus(n);

				expect(fn).toHaveBeenCalled();
			}
		));

		test('should focus container by node', testScenario(
			scenarios.complexTree,
			(root) => {
				configureContainer('first-container');

				const n = root.querySelector('[data-spotlight-id="first-container"]');
				const fn = mockFocus(n.querySelector('.spottable'));
				Spotlight.focus(n);

				expect(fn).toHaveBeenCalled();
			}
		));

		test('should focus spottable by selector', testScenario(
			scenarios.complexTree,
			(root) => {
				const n = root.querySelector('[data-spotlight-id="s1"]');
				const fn = mockFocus(n);
				Spotlight.focus('[data-spotlight-id="s1"]');

				expect(fn).toHaveBeenCalled();
			}
		));

		test('should focus container by selector', testScenario(
			scenarios.complexTree,
			(root) => {
				configureContainer('first-container');

				const n = root.querySelector('[data-spotlight-id="first-container"]');
				const fn = mockFocus(n.querySelector('.spottable'));
				Spotlight.focus('[data-spotlight-id="first-container"]');

				expect(fn).toHaveBeenCalled();
			}
		));

		test('should pass preventScroll option', testScenario(
			scenarios.complexTree,
			(root) => {
				const fn = mockFocus(root.querySelector('[data-spotlight-id="s1"]'));
				Spotlight.focus('s1', {preventScroll: true});

				expect(fn).toHaveBeenCalledWith({preventScroll: true});
			}
		));
	});

	describe('#move', () => {
		beforeEach(setupContainers);
		afterEach(teardownContainers);

		test('should return false when the direction is not one of \'left\', \'right\', \'up\' or \'down\'', testScenario(
			scenarios.complexTree,
			() => {
				const actual = Spotlight.move('leeeft');
				expect(actual).toBe(false);
			}
		));

		test('should return to the element focus came from when rememberSource is set', testScenario(
			container({
				[containerAttribute]: 'columns',
				children: join(
					spottable({id: 'a', tabindex: 0}),
					spottable({id: 'b', tabindex: 0}),
					spottable({id: 'c', tabindex: 0})
				)
			}),
			(root) => {
				configureContainer('columns', {rememberSource: true});

				const a = root.querySelector('#a');
				const b = root.querySelector('#b');
				const c = root.querySelector('#c');
				const rect = (top, left, width, height) => ({
					top,
					left,
					width,
					height,
					right: left + width,
					bottom: top + height
				});

				// A is the top of the left column, B the bottom, and C a tall button on the right.
				a.getBoundingClientRect = () => rect(0, 0, 10, 10);
				b.getBoundingClientRect = () => rect(20, 0, 10, 10);
				c.getBoundingClientRect = () => rect(0, 20, 10, 30);

				expect(Spotlight.move('right', '#b')).toBe(true);
				expect(document.activeElement).toBe(c);

				expect(Spotlight.move('left')).toBe(true);
				expect(document.activeElement).toBe(b);
			}
		));
	});

	describe('#initialize', () => {
		beforeEach(() => {
			jest.spyOn(window, 'addEventListener').mockImplementationOnce(() => {});
		});
		afterEach(() => {
			window.addEventListener.mockRestore();
		});

		test('should register event listener of several event types', () => {
			Spotlight.initialize();

			expect(window.addEventListener).toHaveBeenCalledWith('blur', expect.any(Function));
			expect(window.addEventListener).toHaveBeenCalledWith('focus', expect.any(Function));
			expect(window.addEventListener).toHaveBeenCalledWith('keydown', expect.any(Function));
			expect(window.addEventListener).toHaveBeenCalledWith('keyup', expect.any(Function));
			expect(window.addEventListener).toHaveBeenCalledWith('mouseover', expect.any(Function));
			expect(window.addEventListener).toHaveBeenCalledWith('mousemove', expect.any(Function));
		});
	});

	describe('#terminate', () => {
		beforeEach(() => {
			jest.spyOn(window, 'removeEventListener').mockImplementationOnce(() => {});
		});
		afterEach(() => {
			window.removeEventListener.mockRestore();
		});

		test('should remove event listener of several event types', () => {
			Spotlight.terminate();

			expect(window.removeEventListener).toHaveBeenCalledWith('blur', expect.any(Function));
			expect(window.removeEventListener).toHaveBeenCalledWith('focus', expect.any(Function));
			expect(window.removeEventListener).toHaveBeenCalledWith('keydown', expect.any(Function));
			expect(window.removeEventListener).toHaveBeenCalledWith('keyup', expect.any(Function));
			expect(window.removeEventListener).toHaveBeenCalledWith('mouseover', expect.any(Function));
			expect(window.removeEventListener).toHaveBeenCalledWith('mousemove', expect.any(Function));
		});
	});

	describe('#key', () => {
		beforeEach(() => {
			setupContainers();
			Spotlight.initialize();
		});

		afterEach(() => {
			Spotlight.terminate();
			Spotlight.resume();
			teardownContainers();
		});

		test('should reset accelerator on directional keyup', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				const second = root.querySelector('#navigation-1');
				const third = root.querySelector('#navigation-2');

				first.focus();

				dispatch('keydown');
				dispatch('keydown');
				expect(Spotlight.getCurrent()).toBe(second);
				dispatch('keyup');

				dispatch('keydown');
				expect(Spotlight.getCurrent()).toBe(third);
				dispatch('keyup');
			}
		));

		test('should not reset accelerator on non-navigation keyup', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				const second = root.querySelector('#navigation-1');

				first.focus();

				dispatch('keydown');
				expect(Spotlight.getCurrent()).toBe(second);
				dispatch('keyup', 65); // not a direction or enter key: 'A'

				dispatch('keydown');
				expect(Spotlight.getCurrent()).toBe(second);
				dispatch('keyup');
			}
		));

		test('should move focus to the last item on continuous directional keydown without keyup', navigationScenario(
			(root) => {
				jest.useFakeTimers();

				const first = root.querySelector('#navigation-0');
				const last = root.querySelector('#navigation-4');

				first.focus();

				for (let i = 0; i < 10; i++) {
					jest.advanceTimersByTime(250);
					const keyDown = dispatch('keydown');
					expect(keyDown.defaultPrevented).toBe(true);
				}

				expect(Spotlight.getCurrent()).toBe(last);
				dispatch('keyup');
				jest.useRealTimers();
			}
		));

		test('should stop key navigation when pointer moves during key hold until keyup', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				const second = root.querySelector('#navigation-1');

				first.focus();

				dispatch('keydown');
				expect(Spotlight.getCurrent()).toBe(second);

				second.dispatchEvent(new window.MouseEvent('mousemove', {
					clientX: 10,
					clientY: 10,
					bubbles: true
				}));

				const blockedKeyDown = dispatch('keydown', KEY_CODES.UP);
				expect(blockedKeyDown.defaultPrevented).toBe(true);
				expect(Spotlight.getCurrent()).toBe(second);

				dispatch('keyup', KEY_CODES.UP);
				dispatch('keydown', KEY_CODES.UP);
				expect(Spotlight.getCurrent()).toBe(first);

				dispatch('keyup', KEY_CODES.UP);
			}
		));
	});

	describe('#pointer', () => {
		beforeEach(() => {
			setupContainers();
			Spotlight.initialize();
			Spotlight.setPointerMode(true);
		});

		afterEach(() => {
			Spotlight.terminate();
			Spotlight.resume();
			teardownContainers();
		});

		test('should focus spottable element on mouseover in pointer mode', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				const second = root.querySelector('#navigation-1');

				first.focus();

				const event = new window.MouseEvent('mouseover', {
					clientX: 15,
					clientY: 15,
					bubbles: true,
					cancelable: true
				});
				second.dispatchEvent(event);

				expect(Spotlight.getCurrent()).toBe(second);
				expect(event.defaultPrevented).toBe(false);
			}
		));

		test('should blur current item when pointer moves outside focusable items', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				first.focus();
				expect(Spotlight.getCurrent()).toBe(first);

				root.dispatchEvent(new window.MouseEvent('mousemove', {
					clientX: 30,
					clientY: 30,
					bubbles: true
				}));

				expect(Spotlight.getCurrent()).toBeUndefined();
				expect(Spotlight.getPointerMode()).toBe(true);
			}
		));
	});
});
