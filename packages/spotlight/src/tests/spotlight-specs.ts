import {addAll, removeAll} from '@enact/core/keymap';

import {
	configureContainer,
	configureDefaults,
	containerAttribute,
	getContainerLastFocusedElement,
	removeAllContainers,
	rootContainerId,
	setLastContainer
} from '../container';
import {updatePointerPosition} from '../pointer';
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
const navigationNode = (index) => spottable({id: `navigation-${index}`, tabIndex: -1});

const KEY_CODES = {
	ENTER: 13,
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
			someNodes(navigationNode, 5)
		)})
	),
	// two stacked containers: 'upper' holds two items and 'lower' holds the one below them
	stackedContainers: join(
		container({[containerAttribute]: 'upper', children: join(
			spottable({id: 'upper-0', tabIndex: -1}),
			spottable({id: 'upper-1', tabIndex: -1})
		)}),
		container({[containerAttribute]: 'lower', children: join(
			spottable({id: 'lower-0', tabIndex: -1})
		)})
	),
	nestedEmptyContainer: container({[containerAttribute]: 'outer', children: join(
		spottable({id: 'outer-item', tabIndex: -1}),
		container({[containerAttribute]: 'inner', children: nonSpottable()})
	)}),
	mutedContainer: join(
		spottable({id: 'unmuted-item'}),
		node({id: 'plain-node'}),
		container({
			[containerAttribute]: 'muted-container',
			'data-spotlight-container-muted': true,
			children: spottable({id: 'muted-item'})
		})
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

const mockFocus = (n: Element | null) => {
	const fn = jest.fn().mockImplementation(() => true);
	Object.defineProperty(n!, 'focus', {
		get: () => fn
	});

	return fn;
};

const dispatch = (type, keyCode = KEY_CODES.DOWN) => {
	const keyboardEvent = new window.KeyboardEvent(type, {keyCode, cancelable: true});
	window.dispatchEvent(keyboardEvent);

	return keyboardEvent;
};

// `Spotlight.terminate()` keeps the key hold and window blur state, so finish any key press or
// window blur left open by a test (e.g. one that failed midway) while the listeners are still attached
const resetSpotlightState = () => {
	dispatch('keyup');
	window.dispatchEvent(new window.FocusEvent('focus'));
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

// stacks every spottable vertically, 20px apart, in document order
const layOutVertically = (root) => root.querySelectorAll('.spottable').forEach((el, index) => setRect(el, index * 20));

const navigationScenario = (callback) => testScenario(
	scenarios.navigationTree,
	(root) => {
		configureContainer('main-container');
		layOutVertically(root);
		callback(root);
	}
);

const stackedContainersScenario = (callback) => testScenario(
	scenarios.stackedContainers,
	(root) => {
		configureContainer('upper');
		configureContainer('lower');
		layOutVertically(root);
		callback(root);
	}
);

const mouseEvent = (type, clientX, clientY) => new window.MouseEvent(type, {
	clientX,
	clientY,
	bubbles: true,
	cancelable: true
});

describe('Spotlight', () => {
	// The last pointer position is module state that outlives `Spotlight.terminate()`. Clear it so
	// that no test depends on the coordinates a previous test left behind.
	afterEach(() => {
		updatePointerPosition(null, null);
	});

	describe('#focus', () => {
		beforeEach(setupContainers);
		afterEach(() => {
			Spotlight.resume();
			teardownContainers();
		});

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

				const n = root.querySelector('[data-spotlight-id="first-container"]')!;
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

				const n = root.querySelector('[data-spotlight-id="first-container"]')!;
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

		test('should not move focus in pointer mode but should remember the target as last focused', navigationScenario(
			(root) => {
				const second = root.querySelector('#navigation-1');
				Spotlight.setPointerMode(true);

				expect(Spotlight.focus(second)).toBe(false);
				expect(Spotlight.getCurrent()).toBeUndefined();
				expect(getContainerLastFocusedElement('main-container')).toBe(second);
			}
		));

		test('should activate the container when focusing it by id in pointer mode', navigationScenario(
			() => {
				Spotlight.setPointerMode(true);

				expect(Spotlight.focus('main-container')).toBe(false);
				expect(Spotlight.getActiveContainer()).toBe('main-container');
			}
		));

		test('should not refocus the element that already has focus', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				first.focus();
				const spy = jest.spyOn(first, 'focus');

				expect(Spotlight.focus(first)).toBe(true);
				expect(spy).not.toHaveBeenCalled();
			}
		));

		test('should focus and track the element while paused', navigationScenario(
			(root) => {
				const second = root.querySelector('#navigation-1');
				Spotlight.pause();

				expect(Spotlight.focus(second)).toBe(true);
				expect(Spotlight.getCurrent()).toBe(second);
				expect(getContainerLastFocusedElement('main-container')).toBe(second);
			}
		));

		test('should record the redirected element as last focused when a focus handler moves focus', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				const third = root.querySelector('#navigation-2');
				first.addEventListener('focus', () => Spotlight.focus(third), {once: true});

				expect(Spotlight.focus(first)).toBe(true);
				expect(Spotlight.getCurrent()).toBe(third);
				expect(getContainerLastFocusedElement('main-container')).toBe(third);
			}
		));

		test('should record the redirected element as last focused when a focus handler moves focus while paused', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				const third = root.querySelector('#navigation-2');
				first.addEventListener('focus', () => Spotlight.focus(third), {once: true});
				Spotlight.pause();

				expect(Spotlight.focus(first)).toBe(true);
				expect(Spotlight.getCurrent()).toBe(third);
				expect(getContainerLastFocusedElement('main-container')).toBe(third);
			}
		));

		test('should record the final element as last focused when focus handlers move focus more than once', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				const third = root.querySelector('#navigation-2');
				const fourth = root.querySelector('#navigation-3');
				first.addEventListener('focus', () => Spotlight.focus(third), {once: true});
				first.addEventListener('focus', () => Spotlight.focus(fourth), {once: true});

				expect(Spotlight.focus(first)).toBe(true);
				expect(Spotlight.getCurrent()).toBe(fourth);
				expect(getContainerLastFocusedElement('main-container')).toBe(fourth);
			}
		));

		test('should record the final element as last focused when focus handlers move focus more than once while paused', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				const third = root.querySelector('#navigation-2');
				const fourth = root.querySelector('#navigation-3');
				first.addEventListener('focus', () => Spotlight.focus(third), {once: true});
				first.addEventListener('focus', () => Spotlight.focus(fourth), {once: true});
				Spotlight.pause();

				expect(Spotlight.focus(first)).toBe(true);
				expect(Spotlight.getCurrent()).toBe(fourth);
				expect(getContainerLastFocusedElement('main-container')).toBe(fourth);
			}
		));

		test('should record the original element as last focused when the redirect target does not take focus', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				const third = root.querySelector('#navigation-2');
				third.removeAttribute('tabindex');
				first.addEventListener('focus', () => Spotlight.focus(third), {once: true});

				expect(Spotlight.focus(first)).toBe(true);
				expect(Spotlight.getCurrent()).toBe(first);
				expect(getContainerLastFocusedElement('main-container')).toBe(first);
			}
		));

		test('should record the original element as last focused when the redirect target does not take focus while paused', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				const third = root.querySelector('#navigation-2');
				third.removeAttribute('tabindex');
				first.addEventListener('focus', () => Spotlight.focus(third), {once: true});
				Spotlight.pause();

				expect(Spotlight.focus(first)).toBe(true);
				expect(Spotlight.getCurrent()).toBe(first);
				expect(getContainerLastFocusedElement('main-container')).toBe(first);
			}
		));

		test('should record the original element as last focused when a focus handler returns focus to it', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				const third = root.querySelector('#navigation-2');
				first.addEventListener('focus', () => {
					Spotlight.focus(third);
					first.focus();
				}, {once: true});

				expect(Spotlight.focus(first)).toBe(true);
				expect(Spotlight.getCurrent()).toBe(first);
				expect(getContainerLastFocusedElement('main-container')).toBe(first);
			}
		));

		test('should record the original element as last focused when a focus handler returns focus to it while paused', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				const third = root.querySelector('#navigation-2');
				first.addEventListener('focus', () => {
					Spotlight.focus(third);
					first.focus();
				}, {once: true});
				Spotlight.pause();

				expect(Spotlight.focus(first)).toBe(true);
				expect(Spotlight.getCurrent()).toBe(first);
				expect(getContainerLastFocusedElement('main-container')).toBe(first);
			}
		));

		test('should focus within the outer container when the container has no spottable and `toOuterContainer` is set', testScenario(
			scenarios.nestedEmptyContainer,
			(root) => {
				configureContainer('outer');
				configureContainer('inner');

				expect(Spotlight.focus('inner')).toBe(false);
				expect(Spotlight.getCurrent()).toBeUndefined();

				expect(Spotlight.focus('inner', {toOuterContainer: true})).toBe(true);
				expect(Spotlight.getCurrent()).toBe(root.querySelector('#outer-item'));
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

		test('should return false when nothing is focused and no selector is given', navigationScenario(
			() => {
				expect(Spotlight.move('down')).toBe(false);
				expect(Spotlight.getCurrent()).toBeUndefined();
			}
		));

		test('should return false and notify the container when there is no target in the direction', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				const onLeaveContainerFail = jest.fn();
				configureContainer('main-container', {onLeaveContainerFail});

				expect(Spotlight.move('up', '#navigation-0')).toBe(false);
				expect(onLeaveContainerFail).toHaveBeenCalledWith({
					type: 'onLeaveContainerFail',
					direction: 'up',
					target: first
				});
			}
		));
	});

	describe('#initialize', () => {
		let addListenerSpy: jest.SpiedFunction<typeof window.addEventListener>;

		beforeEach(() => {
			addListenerSpy = jest.spyOn(window, 'addEventListener').mockImplementationOnce(() => {});
		});
		afterEach(() => {
			addListenerSpy.mockRestore();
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
		let removeListenerSpy: jest.SpiedFunction<typeof window.removeEventListener>;

		beforeEach(() => {
			removeListenerSpy = jest.spyOn(window, 'removeEventListener').mockImplementationOnce(() => {});
		});
		afterEach(() => {
			removeListenerSpy.mockRestore();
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
			// restore real timers here so a failing test using fake timers cannot leak them
			jest.useRealTimers();
			resetSpotlightState();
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
				// freeze Date.now so every repeat falls in the accelerator's first frequency bucket,
				// where only one out of every three repeated keydowns moves focus
				jest.useFakeTimers();

				const first = root.querySelector('#navigation-0');
				const last = root.querySelector('#navigation-4');

				first.focus();

				for (let i = 0; i < 10; i++) {
					const keyDown = dispatch('keydown');
					expect(keyDown.defaultPrevented).toBe(true);
				}

				expect(Spotlight.getCurrent()).toBe(last);
				dispatch('keyup');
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

		test('should not navigate while paused but should leave pointer mode', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				first.focus();
				Spotlight.setPointerMode(true);
				Spotlight.pause();

				const keyDown = dispatch('keydown');
				dispatch('keyup');

				expect(Spotlight.getCurrent()).toBe(first);
				expect(keyDown.defaultPrevented).toBe(false);
				expect(Spotlight.getPointerMode()).toBe(false);
			}
		));

		test('should ignore keys that are neither directional nor enter', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				first.focus();

				const keyDown = dispatch('keydown', 65); // 'A'
				dispatch('keyup', 65);

				expect(Spotlight.getCurrent()).toBe(first);
				expect(keyDown.defaultPrevented).toBe(false);
			}
		));

		test('should not prevent the default action of the enter key', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				first.focus();

				const keyDown = dispatch('keydown', KEY_CODES.ENTER);
				dispatch('keyup', KEY_CODES.ENTER);

				expect(Spotlight.getCurrent()).toBe(first);
				expect(keyDown.defaultPrevented).toBe(false);
			}
		));

		test('should navigate from the last pointer position when nothing is focused', navigationScenario(
			(root) => {
				// pointer rests on an empty area between the second and the third item
				root.dispatchEvent(mouseEvent('mousemove', 5, 35));
				expect(Spotlight.getCurrent()).toBeUndefined();

				dispatch('keydown');
				dispatch('keyup');

				expect(Spotlight.getCurrent()).toBe(root.querySelector('#navigation-2'));
			}
		));

		test('should restore focus to the last focused element when nothing can be found from the pointer position', navigationScenario(
			(root) => {
				const third = root.querySelector('#navigation-2');
				Spotlight.focus(third);

				// moving the pointer to an empty area below all items blurs the focused item
				root.dispatchEvent(mouseEvent('mousemove', 5, 500));
				expect(Spotlight.getCurrent()).toBeUndefined();

				dispatch('keydown');
				dispatch('keyup');

				expect(Spotlight.getCurrent()).toBe(third);
			}
		));

		describe('with a pointer hide key', () => {
			const keyMap = {pointerHide: 999};

			beforeAll(() => addAll(keyMap));
			afterAll(() => removeAll(keyMap));

			test('should restore focus once the pointer is hidden', navigationScenario(
				(root) => {
					jest.useFakeTimers();
					const second = root.querySelector('#navigation-1');
					Spotlight.focus(second);

					root.dispatchEvent(mouseEvent('mousemove', 5, 600));
					expect(Spotlight.getCurrent()).toBeUndefined();

					dispatch('keydown', keyMap.pointerHide);
					dispatch('keyup', keyMap.pointerHide);
					// pointer is hidden after a short delay
					jest.advanceTimersByTime(30);

					expect(Spotlight.getPointerMode()).toBe(false);
					expect(Spotlight.getCurrent()).toBe(second);
				}
			));
		});

		describe('when holding a directional key', () => {
			// With a frozen clock, the accelerator lets the first keydown through and then skips two
			// out of every three repeated keydowns
			const holdKeyUntilNextMove = () => {
				dispatch('keydown');
				dispatch('keydown');
				dispatch('keydown');
			};

			beforeEach(() => {
				jest.useFakeTimers();
			});

			test('should not leave the current container', stackedContainersScenario(
				(root) => {
					root.querySelector('#upper-0').focus();

					dispatch('keydown');
					expect(Spotlight.getCurrent()).toBe(root.querySelector('#upper-1'));

					holdKeyUntilNextMove();
					expect(Spotlight.getCurrent()).toBe(root.querySelector('#upper-1'));

					dispatch('keyup');
					dispatch('keydown');
					dispatch('keyup');
					expect(Spotlight.getCurrent()).toBe(root.querySelector('#lower-0'));
				}
			));

			test('should leave the current container when it is configured with `continue5WayHold`', stackedContainersScenario(
				(root) => {
					configureContainer('upper', {continue5WayHold: true});
					root.querySelector('#upper-0').focus();

					dispatch('keydown');
					expect(Spotlight.getCurrent()).toBe(root.querySelector('#upper-1'));

					holdKeyUntilNextMove();
					dispatch('keyup');
					expect(Spotlight.getCurrent()).toBe(root.querySelector('#lower-0'));
				}
			));

			test('should leave the current container on the next keydown after `resetKeyHoldState`', stackedContainersScenario(
				(root) => {
					root.querySelector('#upper-0').focus();

					dispatch('keydown');
					expect(Spotlight.getCurrent()).toBe(root.querySelector('#upper-1'));

					Spotlight.resetKeyHoldState();
					dispatch('keydown');
					dispatch('keyup');
					expect(Spotlight.getCurrent()).toBe(root.querySelector('#lower-0'));
				}
			));
		});
	});

	describe('#window focus', () => {
		beforeEach(() => {
			setupContainers();
			Spotlight.initialize();
		});

		afterEach(() => {
			resetSpotlightState();
			Spotlight.terminate();
			teardownContainers();
		});

		const blurWindow = () => window.dispatchEvent(new window.FocusEvent('blur'));
		const focusWindow = () => window.dispatchEvent(new window.FocusEvent('focus'));

		test('should blur the focused element and leave pointer mode when the window loses focus', navigationScenario(
			(root) => {
				Spotlight.focus(root.querySelector('#navigation-1'));
				Spotlight.setPointerMode(true);

				blurWindow();

				expect(Spotlight.getCurrent()).toBeUndefined();
				expect(Spotlight.getPointerMode()).toBe(false);
			}
		));

		test('should restore focus to the last focused element when the window regains focus', navigationScenario(
			(root) => {
				const second = root.querySelector('#navigation-1');
				Spotlight.focus(second);

				blurWindow();
				focusWindow();

				expect(Spotlight.getCurrent()).toBe(second);
			}
		));

		test('should focus the default element when the last focused element is no longer spottable', navigationScenario(
			(root) => {
				const second = root.querySelector('#navigation-1');
				Spotlight.focus(second);

				blurWindow();
				second.classList.remove('spottable');
				focusWindow();

				expect(Spotlight.getCurrent()).toBe(root.querySelector('#navigation-0'));
			}
		));

		test('should not move focus when the window gains focus without having been blurred', navigationScenario(
			(root) => {
				const third = root.querySelector('#navigation-2');
				Spotlight.focus(root.querySelector('#navigation-1'));
				// the app moved focus on its own
				third.focus();

				focusWindow();

				expect(Spotlight.getCurrent()).toBe(third);
			}
		));
	});

	describe('on webOS', () => {
		const webOSUserAgent = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
		const keyboardStateChange = (visibility) => {
			const event = new window.Event('keyboardStateChange');
			event.visibility = visibility;
			document.dispatchEvent(event);
		};
		const pointerLeave = () => document.dispatchEvent(new window.CustomEvent('webOSMouse', {detail: {type: 'Leave'}}));
		let userAgentSpy;

		beforeEach(() => {
			// `platform` re-reads the user agent on every access only when `__DEV__` is set, as it is in tests
			userAgentSpy = jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(webOSUserAgent);
			window.webOSSystem = {cursor: {visibility: true}};
			setupContainers();
			Spotlight.initialize();
		});

		afterEach(() => {
			resetSpotlightState();
			Spotlight.terminate();
			Spotlight.resume();
			teardownContainers();
			delete window.webOSSystem;
			userAgentSpy.mockRestore();
		});

		test('should start in pointer mode when the cursor is visible', () => {
			expect(Spotlight.getPointerMode()).toBe(true);
		});

		test('should blur the focused element when the pointer leaves the window', navigationScenario(
			(root) => {
				Spotlight.setPointerMode(false);
				Spotlight.focus(root.querySelector('#navigation-0'));

				pointerLeave();

				expect(Spotlight.getCurrent()).toBeUndefined();
				expect(Spotlight.getPointerMode()).toBe(false);
			}
		));

		test('should not blur the focused element when the pointer leaves the window while paused', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				Spotlight.setPointerMode(false);
				Spotlight.focus(first);
				Spotlight.pause();

				pointerLeave();

				expect(Spotlight.getCurrent()).toBe(first);
			}
		));

		test('should not restore focus when the window regains focus while the cursor is visible', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				Spotlight.setPointerMode(false);
				Spotlight.focus(first);

				window.dispatchEvent(new window.FocusEvent('blur'));
				window.dispatchEvent(new window.FocusEvent('focus'));

				expect(Spotlight.getCurrent()).toBeUndefined();
				expect(Spotlight.getPointerMode()).toBe(true);
			}
		));

		test('should sync pointer mode with the cursor when the virtual keyboard is hidden', () => {
			Spotlight.setPointerMode(false);

			keyboardStateChange(true);
			expect(Spotlight.getPointerMode()).toBe(false);

			keyboardStateChange(false);
			expect(Spotlight.getPointerMode()).toBe(true);
		});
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

				// over the second item, which is laid out at y 20-30
				const event = new window.MouseEvent('mouseover', {
					clientX: 5,
					clientY: 25,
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

		test('should focus the spottable element under the pointer on mousemove', navigationScenario(
			(root) => {
				const second = root.querySelector('#navigation-1');
				root.querySelector('#navigation-0').focus();

				second.dispatchEvent(mouseEvent('mousemove', 5, 25));

				expect(Spotlight.getCurrent()).toBe(second);
			}
		));

		test('should not change focus on mouseover when the pointer has not moved', navigationScenario(
			(root) => {
				const second = root.querySelector('#navigation-1');
				second.dispatchEvent(mouseEvent('mousemove', 6, 26));
				expect(Spotlight.getCurrent()).toBe(second);

				// e.g. content scrolled under a resting pointer
				root.querySelector('#navigation-2').dispatchEvent(mouseEvent('mouseover', 6, 26));

				expect(Spotlight.getCurrent()).toBe(second);
			}
		));

		test('should only enter pointer mode without changing focus on pointer movement while paused', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				first.focus();
				Spotlight.setPointerMode(false);
				Spotlight.pause();

				root.querySelector('#navigation-1').dispatchEvent(mouseEvent('mousemove', 7, 27));

				expect(Spotlight.getCurrent()).toBe(first);
				expect(Spotlight.getPointerMode()).toBe(true);
			}
		));

		test('should not focus on mouseover while paused', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				first.focus();
				Spotlight.pause();

				const event = mouseEvent('mouseover', 8, 28);
				root.querySelector('#navigation-1').dispatchEvent(event);

				expect(Spotlight.getCurrent()).toBe(first);
				expect(event.defaultPrevented).toBe(false);
			}
		));

		test('should blur the focused element when a touch ends outside of it', navigationScenario(
			(root) => {
				const first = root.querySelector('#navigation-0');
				first.focus();

				first.dispatchEvent(new window.TouchEvent('touchend', {bubbles: true}));
				expect(Spotlight.getCurrent()).toBe(first);

				root.querySelector('#navigation-2').dispatchEvent(new window.TouchEvent('touchend', {bubbles: true}));
				expect(Spotlight.getCurrent()).toBeUndefined();
			}
		));
	});

	describe('container management', () => {
		beforeEach(setupContainers);
		afterEach(teardownContainers);

		test('should throw when no container id is given', () => {
			expect(() => Spotlight.unmount()).toThrow('Please assign the "containerId"!');
			expect(() => Spotlight.remove()).toThrow('Please assign the "containerId"!');
			expect(() => Spotlight.getSpottableDescendants()).toThrow('Please assign the "containerId"!');
		});

		test('should remove a container and fall back to the root container when it was active', navigationScenario(
			() => {
				Spotlight.setActiveContainer('main-container');

				expect(Spotlight.remove('main-container')).toBe(true);
				expect(Spotlight.getActiveContainer()).toBe(rootContainerId);
				expect(Spotlight.remove('main-container')).toBe(false);
			}
		));

		test('should fall back to the root container when the active container is unmounted', navigationScenario(
			() => {
				Spotlight.setActiveContainer('main-container');
				expect(Spotlight.getActiveContainer()).toBe('main-container');

				Spotlight.unmount('main-container');

				expect(Spotlight.getActiveContainer()).toBe(rootContainerId);
			}
		));

		test('should exclude and restore the descendants of a container when its selector is disabled and enabled', navigationScenario(
			(root) => {
				const spottables = Array.from(root.querySelectorAll('.spottable'));

				expect(Spotlight.disableSelector('main-container')).toBe(true);
				expect(Spotlight.getSpottableDescendants('main-container')).toHaveLength(0);

				expect(Spotlight.enableSelector('main-container')).toBe(true);
				expect(Spotlight.getSpottableDescendants('main-container')).toEqual(spottables);
			}
		));

		test('should return false when toggling the selector of an unknown container', () => {
			expect(Spotlight.disableSelector('unknown-container')).toBe(false);
			expect(Spotlight.enableSelector('unknown-container')).toBe(false);
		});
	});

	describe('#isMuted', () => {
		beforeEach(setupContainers);
		afterEach(teardownContainers);

		test('should be true only for spottables within a muted container', testScenario(
			scenarios.mutedContainer,
			(root) => {
				expect(Spotlight.isMuted(root.querySelector('#muted-item'))).toBe(true);
				expect(Spotlight.isMuted(root.querySelector('#unmuted-item'))).toBe(false);
				// e.g. `Spotlight.isMuted(Spotlight.getCurrent())` when nothing is focused
				expect(Spotlight.isMuted()).toBe(false);
			}
		));
	});

	describe('#isSpottable', () => {
		beforeEach(setupContainers);
		afterEach(teardownContainers);

		test('should be true only for elements matching the spottable selector', testScenario(
			scenarios.mutedContainer,
			(root) => {
				expect(Spotlight.isSpottable(root.querySelector('#unmuted-item'))).toBe(true);
				expect(Spotlight.isSpottable(root.querySelector('#plain-node'))).toBe(false);
				// e.g. `Spotlight.isSpottable(Spotlight.getCurrent())` when nothing is focused
				expect(Spotlight.isSpottable()).toBe(false);
			}
		));
	});
});
