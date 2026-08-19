import {
	configureContainer,
	configureDefaults,
	containerAttribute,
	getAllContainerIds,
	removeContainer,
	rootContainerId,
	setContainerPreviousTarget,
	setDefaultContainer
} from '../container';

import {
	getNavigableTarget,
	getNearestTargetFromPosition,
	getTargetByContainer,
	getTargetByDirectionFromElement,
	getTargetByDirectionFromPosition,
	getTargetBySelector
} from '../target';

import {
	container,
	join,
	node,
	someSpottables,
	spottable,
	testScenario,
	toDOMRect
} from './utils';

const nonSpottable = () => node({className: 'other'});

const position = (top: number, left: number) => `position: absolute; top: ${top}px; left: ${left}px; height: 10px; width: 10px;`;

const positionedSpottable = (id: string, top: number, left: number) => {
	return spottable({
		id,
		style: position(top, left)
	});
};

const grid = () => container({
	[containerAttribute]: 'grid',
	style: 'position: relative; height: 30px; width: 30px;',
	children: join(
		positionedSpottable('top-left', 0, 0),
		positionedSpottable('top-center', 0, 10),
		positionedSpottable('top-right', 0, 20),
		positionedSpottable('middle-left', 10, 0),
		positionedSpottable('middle-center', 10, 10),
		positionedSpottable('middle-right', 10, 20),
		positionedSpottable('bottom-left', 20, 0),
		positionedSpottable('bottom-center', 20, 10),
		positionedSpottable('bottom-right', 20, 20)
	)
});

const scenarios = {
	complexTree: join(
		spottable(nonSpottable()),
		container({[containerAttribute]: 'first-container', children: join(
			someSpottables(2),
			container({[containerAttribute]: 'second-container', children: join(
				someSpottables(3),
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
	nonSpottableInContainer: join(
		spottable({id: 'in-root'}),
		container({[containerAttribute]: 'first', children: join(
			nonSpottable(),
			spottable({id: 'in-first'})
		)}),
		container({[containerAttribute]: 'second', children: join(
			nonSpottable()
		)})
	),
	grid: join(
		spottable({id: 'before-grid', style: 'height: 10px'}),
		grid(),
		spottable({id: 'after-grid', style: 'height: 10px'})
	),
	overlap: node({
		style: 'position: relative',
		children: join(
			grid(),
			spottable({
				id: 'over-middle-center',
				style: 'position: absolute; top: 12px; left: 15px; height: 1px; width: 1px;'
			})
		)
	}),
	overflow: join(
		spottable({id: 'outside-overflow'}),
		node({
			// allocate some empty space so that overflow items would be otherwise navigable
			style: 'height: 100px'
		}),
		container({
			[containerAttribute]: 'overflow-container',
			style: 'position: relative; height: 30px; width: 30px;',
			children: join(
				spottable({
					id: 'overflow-above',
					style: 'position: absolute; top: -10px; left: 0px; height: 10px; width: 10px;'
				}),
				spottable({
					id: 'overflow-below',
					style: 'position: absolute; top: 30px; left: 0px; height: 10px; width: 10px;'
				}),
				spottable({
					id: 'overflow-within',
					style: 'position: absolute; top: 0px; left: 0px; height: 10px; width: 10px;'
				})
			)
		})
	),
	overflowLargeSubContainer: join(
		spottable({id: 'outside-overflow'}),
		node({
			// allocate some empty space so that overflow items would be otherwise navigable
			style: 'height: 100px'
		}),
		container({
			[containerAttribute]: 'overflow-container',
			style: 'position: relative; height: 30px; width: 30px;',
			children: join(
				container({
					[containerAttribute]: 'inside',
					// subcontainer is taller than overflow-container
					style: 'position: absolute; top: -10px; left: 0px; height: 50px; width: 10px;',
					children: join(
						node({
							// allocate space to push following spottable into view
							style: 'height: 10px'
						}),
						spottable({
							id: 'in-large-container'
						})
					)
				}),
				spottable({
					id: 'below-large-container',
					style: 'position: absolute; top: 40px; left: 0px; height: 10px; width: 10px;'
				})
			)
		})
	),
	emptyContainer: join(
		positionedSpottable('above', 0, 10),
		container({
			[containerAttribute]: 'empty-container',
			style: position(10, 10)
		}),
		positionedSpottable('below', 30, 0)
	),
	emptyContainerOverlap: join(
		positionedSpottable('above', 5, 10),
		container({
			[containerAttribute]: 'empty-container',
			style: position(10, 10)
		}),
		positionedSpottable('below', 30, 0)
	),
	// A above B on the left, and a tall C on the right. Geometry from C going left prefers A.
	rememberSource: container({
		[containerAttribute]: 'columns',
		children: join(
			spottable({id: 'a'}),
			spottable({id: 'b'}),
			spottable({id: 'c'})
		)
	})
};

import type {ContainerTarget} from '../../types/ContainerTarget';

const safeTarget = <T, >(n: ContainerTarget | null | undefined, fn: (el: Element) => T): T | 'NOT FOUND' =>
	(n && typeof n !== 'string') ? fn(n) : 'NOT FOUND';

const queryEl = (root: ParentNode, selector: string): Element => root.querySelector(selector)!;

const setupContainers = () => {
	configureDefaults({
		selector: '.spottable'
	});
	configureContainer(rootContainerId);
};

const teardownContainers = () => {
	// clean up any containers we create for safe tests
	getAllContainerIds().forEach(removeContainer);
	setDefaultContainer();
};

// NOTE: Skipping most tests because JSDOM does not support measurements
describe('target', () => {
	beforeEach(setupContainers);
	afterEach(teardownContainers);

	describe('#getNavigableTarget', () => {
		test('should find spottable parent', testScenario(
			scenarios.complexTree,
			(root) => {
				const other = queryEl(root, '.other');

				const expected = other.parentNode;
				const actual = getNavigableTarget(other);

				expect(actual).toBe(expected);
			}
		));

		test('should skip containers', testScenario(
			scenarios.nonSpottableInContainer,
			(root) => {
				configureContainer('first');
				const other = queryEl(root, '.other');

				const expected = null;
				const actual = getNavigableTarget(other);

				expect(actual).toBe(expected);
			}
		));

		test('should respect container-specific selector', testScenario(
			scenarios.nonSpottableInContainer,
			(root) => {
				// make '.other' a valid spottable element
				configureContainer('first', {
					selector: '.other'
				});
				const other = queryEl(root, '.other');

				const expected = other;
				const actual = getNavigableTarget(other);

				expect(actual).toBe(expected);
			}
		));

		test('should respect disabled containers', testScenario(
			scenarios.complexTree,
			(root) => {
				configureContainer('third-container');
				const other = queryEl(root, `[${containerAttribute}='third-container'] .spottable`);

				const expected = null;
				const actual = getNavigableTarget(other);

				expect(actual).toBe(expected);
			}
		));
	});

	describe('#getTargetByContainer', () => {
		test('should find spottable element within provided container', testScenario(
			scenarios.complexTree,
			() => {
				configureContainer('first-container');

				const expected = 'spottable';
				const actual = safeTarget(
					getTargetByContainer('first-container'),
					t => t.className
				);

				expect(actual).toBe(expected);
			}
		));

		test(
			'should return null when container does not contain any spottable elements',
			testScenario(
				scenarios.nonSpottableInContainer,
				() => {
					configureContainer('first');
					configureContainer('second');

					const expected = null;
					const actual = getTargetByContainer('second');

					expect(actual).toBe(expected);
				}
			)
		);

		test(
			'should find the first spottable in the root when no container specified',
			testScenario(
				scenarios.nonSpottableInContainer,
				() => {
					configureContainer('first');
					configureContainer('second');

					const expected = 'in-root';
					const actual = safeTarget(
						getTargetByContainer(),
						t => t.id
					);

					expect(actual).toBe(expected);
				}
			)
		);

		test(
			'should find the first spottable in the default container when set and no container specified',
			testScenario(
				scenarios.nonSpottableInContainer,
				() => {
					configureContainer('first');
					configureContainer('second');
					setDefaultContainer('first');

					const expected = 'spottable';
					const actual = safeTarget(
						getTargetByContainer(),
						t => t.className
					);

					expect(actual).toBe(expected);
				}
			)
		);

		test('should return `default-element` when last focused is unset', testScenario(
			scenarios.grid,
			() => {
				configureContainer('grid', {
					enterTo: 'last-focused',
					defaultElement: '#middle-center'
				});

				const expected = 'middle-center';
				const actual = safeTarget(
					getTargetByContainer('grid'),
					t => t.id
				);

				expect(actual).toBe(expected);
			}
		));

		test('should return `default-element` when `last-focused` is requested but is unset', testScenario(
			scenarios.grid,
			() => {
				configureContainer('grid', {
					defaultElement: '#middle-center'
				});

				const expected = 'middle-center';
				const actual = safeTarget(
					getTargetByContainer('grid', 'last-focused'),
					t => t.id
				);

				expect(actual).toBe(expected);
			}
		));

		test('should return default element when configured for `last-focused` but requested `default-element`', testScenario(
			scenarios.grid,
			() => {
				configureContainer('grid', {
					enterTo: 'last-focused',
					lastFocusedElement: document.querySelector('#top-left'),
					defaultElement: '#middle-center'
				});

				const expected = 'middle-center';
				const actual = safeTarget(
					getTargetByContainer('grid', 'default-element'),
					t => t.id
				);

				expect(actual).toBe(expected);
			}
		));

		test('should return last focused element when configured for `default-element` but requested `last-focused`', testScenario(
			scenarios.grid,
			() => {
				configureContainer('grid', {
					enterTo: 'default-element',
					lastFocusedElement: document.querySelector('#top-left'),
					defaultElement: '#middle-center'
				});

				const expected = 'top-left';
				const actual = safeTarget(
					getTargetByContainer('grid', 'last-focused'),
					t => t.id
				);

				expect(actual).toBe(expected);
			}
		));
	});

	describe('#getTargetBySelector', () => {
		test(
			'should find spottable element within container when "@" prefix used',
			testScenario(
				scenarios.nonSpottableInContainer,
				() => {
					configureContainer('first');

					const expected = 'spottable';
					const actual = safeTarget(
						getTargetBySelector('@first'),
						t => t.className
					);

					expect(actual).toBe(expected);
				}
			)
		);

		test(
			'should find spottable element within container when "#" prefix used',
			testScenario(
				scenarios.nonSpottableInContainer,
				() => {
					configureContainer('first');

					const expected = 'in-first';
					const actual = safeTarget(
						getTargetBySelector('#in-first'),
						t => t.id
					);

					expect(actual).toBe(expected);
				}
			)
		);

		test(
			'should return null when the node exists but is not navigable within its container',
			testScenario(
				scenarios.nonSpottableInContainer,
				() => {
					configureContainer('first', {
						navigableFilter: () => false
					});

					const expected = null;
					const actual = getTargetBySelector('#in-first');

					expect(actual).toBe(expected);
				}
			)
		);

		test(
			'should return null when the node exists but does not match the container\'s selector',
			testScenario(
				scenarios.nonSpottableInContainer,
				() => {
					configureContainer('first');

					const expected = null;
					const actual = getTargetBySelector(`[${containerAttribute}='first'] .other`);

					expect(actual).toBe(expected);
				}
			)
		);

		test('should return null for an empty selectors', testScenario(
			scenarios.nonSpottableInContainer,
			() => {
				const expected = null;

				// eslint-disable-next-line no-undefined
				expect(getTargetBySelector(undefined)).toBe(expected);
				expect(getTargetBySelector(null)).toBe(expected);
				expect(getTargetBySelector('')).toBe(expected);
			}
		));
	});

	describe('#getTargetByDirectionFromElement', () => {
		test('should find target within container by direction', testScenario(
			scenarios.grid,
			(root) => {
				configureContainer('grid');
				const center = queryEl(root, '#middle-center');
				const topCenter = queryEl(root, '#top-center');
				const bottomCenter = queryEl(root, '#bottom-center');
				const middleLeft = queryEl(root, '#middle-left');
				const middleRight = queryEl(root, '#middle-right');

				center.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10});
				topCenter.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 10, height: 10});
				bottomCenter.getBoundingClientRect = () => toDOMRect({top: 20, left: 10, width: 10, height: 10});
				middleLeft.getBoundingClientRect = () => toDOMRect({top: 10, left: 0, width: 10, height: 10});
				middleRight.getBoundingClientRect = () => toDOMRect({top: 10, left: 20, width: 10, height: 10});

				expect(safeTarget(
					getTargetByDirectionFromElement('up', center),
					t => t.id
				)).toBe('top-center');

				expect(safeTarget(
					getTargetByDirectionFromElement('down', center),
					t => t.id
				)).toBe('bottom-center');

				expect(safeTarget(
					getTargetByDirectionFromElement('left', center),
					t => t.id
				)).toBe('middle-left');

				expect(safeTarget(
					getTargetByDirectionFromElement('right', center),
					t => t.id
				)).toBe('middle-right');
			}
		));

		test('should find target within container from floating element', testScenario(
			scenarios.overlap,
			(root) => {
				configureContainer('grid', {
					enterTo: 'default-element',
					defaultElement: '#middle-center'
				});

				const gridContainer = queryEl(root, '[data-spotlight-id="grid"]');
				const overlap = queryEl(root, '#over-middle-center');
				const center = queryEl(root, '#middle-center');
				const topLeft = queryEl(root, '#top-left');
				const topCenter = queryEl(root, '#top-center');
				const topRight = queryEl(root, '#top-right');
				const middleLeft = queryEl(root, '#middle-left');
				const middleRight = queryEl(root, '#middle-right');
				const bottomLeft = queryEl(root, '#bottom-left');
				const bottomCenter = queryEl(root, '#bottom-center');
				const bottomRight = queryEl(root, '#bottom-right');

				// Mock getBoundingClientRect for all elements
				gridContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 30, height: 30, right: 40, bottom: 40});
				topLeft.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
				topCenter.getBoundingClientRect = () => toDOMRect({top: 10, left: 20, width: 10, height: 10, right: 30, bottom: 20});
				topRight.getBoundingClientRect = () => toDOMRect({top: 10, left: 30, width: 10, height: 10, right: 40, bottom: 20});
				middleLeft.getBoundingClientRect = () => toDOMRect({top: 20, left: 10, width: 10, height: 10, right: 20, bottom: 30});
				center.getBoundingClientRect = () => toDOMRect({top: 20, left: 20, width: 10, height: 10, right: 30, bottom: 30});
				middleRight.getBoundingClientRect = () => toDOMRect({top: 20, left: 30, width: 10, height: 10, right: 40, bottom: 30});
				bottomLeft.getBoundingClientRect = () => toDOMRect({top: 30, left: 10, width: 10, height: 10, right: 20, bottom: 40});
				bottomCenter.getBoundingClientRect = () => toDOMRect({top: 30, left: 20, width: 10, height: 10, right: 30, bottom: 40});
				bottomRight.getBoundingClientRect = () => toDOMRect({top: 30, left: 30, width: 10, height: 10, right: 40, bottom: 40});

				// Overlap is a small element floating over middle-center
				overlap.getBoundingClientRect = () => toDOMRect({top: 22, left: 25, width: 1, height: 1, right: 26, bottom: 23});

				expect(safeTarget(
					getTargetByDirectionFromElement('down', overlap),
					t => t.id
				)).toBe('middle-center');
			}
		));

		test(
			'should ignore targets outside the bounds of an overflow container',
			testScenario(
				scenarios.overflow,
				(root) => {
					configureContainer('overflow-container', {
						overflow: true
					});

					const overflowContainer = queryEl(root, '[data-spotlight-id="overflow-container"]');
					const element = queryEl(root, '#outside-overflow');
					const overflowAbove = queryEl(root, '#overflow-above');
					const overflowBelow = queryEl(root, '#overflow-below');
					const overflowWithin = queryEl(root, '#overflow-within');

					// Mock all bounding rects
					overflowContainer.getBoundingClientRect = () => toDOMRect({top: 110, left: 10, width: 30, height: 30, right: 40, bottom: 140});
					element.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
					overflowAbove.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 10, height: 10, right: 20, bottom: 110});
					overflowWithin.getBoundingClientRect = () => toDOMRect({top: 110, left: 10, width: 10, height: 10, right: 20, bottom: 120});
					overflowBelow.getBoundingClientRect = () => toDOMRect({top: 140, left: 10, width: 10, height: 10, right: 20, bottom: 150});

					expect(safeTarget(
						getTargetByDirectionFromElement('down', element),
						t => t.id
					)).toBe('overflow-within');
				}
			)
		);

		test(
			'should find target within container larger than overflow container',
			testScenario(
				scenarios.overflowLargeSubContainer,
				(root) => {
					configureContainer('overflow-container', {
						overflow: true
					});
					configureContainer('inside', {
						enterTo: null
					});

					const overflowContainer = queryEl(root, '[data-spotlight-id="overflow-container"]');
					const insideContainer = queryEl(root, '[data-spotlight-id="inside"]');
					const element = queryEl(root, '#outside-overflow');
					const inLargeContainer = queryEl(root, '#in-large-container');
					const belowLargeContainer = queryEl(root, '#below-large-container');

					// Mock all bounding rects
					overflowContainer.getBoundingClientRect = () => toDOMRect({top: 110, left: 10, width: 30, height: 30, right: 40, bottom: 140});
					insideContainer.getBoundingClientRect = () => toDOMRect({top: 100, left: 10, width: 10, height: 50, right: 20, bottom: 150});
					element.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
					inLargeContainer.getBoundingClientRect = () => toDOMRect({top: 110, left: 10, width: 10, height: 10, right: 20, bottom: 120});
					belowLargeContainer.getBoundingClientRect = () => toDOMRect({top: 150, left: 10, width: 10, height: 10, right: 20, bottom: 160});

					expect(safeTarget(
						getTargetByDirectionFromElement('down', element),
						t => t.id
					)).toBe('in-large-container');
				}
			)
		);

		test(
			'should find target out of bounds of overflow container from within container',
			testScenario(
				scenarios.overflow,
				(root) => {
					configureContainer('overflow-container', {
						overflow: true
					});

					const overflowContainer = queryEl(root, '[data-spotlight-id="overflow-container"]');
					const overflowAbove = queryEl(root, '#overflow-above');
					const overflowBelow = queryEl(root, '#overflow-below');
					const overflowWithin = queryEl(root, '#overflow-within');

					// Mock all bounding rects
					overflowContainer.getBoundingClientRect = () => toDOMRect({top: 110, left: 10, width: 30, height: 30, right: 40, bottom: 140});
					overflowAbove.getBoundingClientRect = () => toDOMRect({top: 100, left: 10, width: 10, height: 10, right: 20, bottom: 110});
					overflowWithin.getBoundingClientRect = () => toDOMRect({top: 110, left: 10, width: 10, height: 10, right: 20, bottom: 120});
					overflowBelow.getBoundingClientRect = () => toDOMRect({top: 140, left: 10, width: 10, height: 10, right: 20, bottom: 150});

					expect(safeTarget(
						getTargetByDirectionFromElement('down', overflowWithin),
						t => t.id
					)).toBe('overflow-below');

					expect(safeTarget(
						getTargetByDirectionFromElement('up', overflowWithin),
						t => t.id
					)).toBe('overflow-above');
				}
			)
		);

		test('should respect enterTo="default-element" containers', testScenario(
			scenarios.grid,
			(root) => {
				configureContainer('grid', {
					restrict: 'none',
					enterTo: 'default-element',
					defaultElement: '#bottom-right'
				});

				const gridContainer = queryEl(root, '[data-spotlight-id="grid"]');
				const beforeGrid = queryEl(root, '#before-grid');
				const afterGrid = queryEl(root, '#after-grid');
				const topLeft = queryEl(root, '#top-left');
				const topCenter = queryEl(root, '#top-center');
				const topRight = queryEl(root, '#top-right');
				const middleLeft = queryEl(root, '#middle-left');
				const middleCenter = queryEl(root, '#middle-center');
				const middleRight = queryEl(root, '#middle-right');
				const bottomLeft = queryEl(root, '#bottom-left');
				const bottomCenter = queryEl(root, '#bottom-center');
				const bottomRight = queryEl(root, '#bottom-right');

				// Mock all bounding rects
				beforeGrid.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 30, height: 10, right: 40, bottom: 10});
				gridContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 30, height: 30, right: 40, bottom: 40});
				afterGrid.getBoundingClientRect = () => toDOMRect({top: 40, left: 10, width: 30, height: 10, right: 40, bottom: 50});

				topLeft.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
				topCenter.getBoundingClientRect = () => toDOMRect({top: 10, left: 20, width: 10, height: 10, right: 30, bottom: 20});
				topRight.getBoundingClientRect = () => toDOMRect({top: 10, left: 30, width: 10, height: 10, right: 40, bottom: 20});
				middleLeft.getBoundingClientRect = () => toDOMRect({top: 20, left: 10, width: 10, height: 10, right: 20, bottom: 30});
				middleCenter.getBoundingClientRect = () => toDOMRect({top: 20, left: 20, width: 10, height: 10, right: 30, bottom: 30});
				middleRight.getBoundingClientRect = () => toDOMRect({top: 20, left: 30, width: 10, height: 10, right: 40, bottom: 30});
				bottomLeft.getBoundingClientRect = () => toDOMRect({top: 30, left: 10, width: 10, height: 10, right: 20, bottom: 40});
				bottomCenter.getBoundingClientRect = () => toDOMRect({top: 30, left: 20, width: 10, height: 10, right: 30, bottom: 40});
				bottomRight.getBoundingClientRect = () => toDOMRect({top: 30, left: 30, width: 10, height: 10, right: 40, bottom: 40});

				expect(safeTarget(
					getTargetByDirectionFromElement('down', beforeGrid),
					t => t.id
				)).toBe('bottom-right');
			}
		));

		test('should respect enterTo="last-focused" containers', testScenario(
			scenarios.grid,
			(root) => {
				configureContainer('grid', {
					restrict: 'none',
					enterTo: 'last-focused',
					lastFocusedElement: queryEl(root, '#bottom-right')
				});

				const gridContainer = queryEl(root, '[data-spotlight-id="grid"]');
				const beforeGrid = queryEl(root, '#before-grid');
				const afterGrid = queryEl(root, '#after-grid');
				const topLeft = queryEl(root, '#top-left');
				const topCenter = queryEl(root, '#top-center');
				const topRight = queryEl(root, '#top-right');
				const middleLeft = queryEl(root, '#middle-left');
				const middleCenter = queryEl(root, '#middle-center');
				const middleRight = queryEl(root, '#middle-right');
				const bottomLeft = queryEl(root, '#bottom-left');
				const bottomCenter = queryEl(root, '#bottom-center');
				const bottomRight = queryEl(root, '#bottom-right');

				// Mock all bounding rects
				beforeGrid.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 30, height: 10, right: 40, bottom: 10});
				gridContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 30, height: 30, right: 40, bottom: 40});
				afterGrid.getBoundingClientRect = () => toDOMRect({top: 40, left: 10, width: 30, height: 10, right: 40, bottom: 50});
				topLeft.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
				topCenter.getBoundingClientRect = () => toDOMRect({top: 10, left: 20, width: 10, height: 10, right: 30, bottom: 20});
				topRight.getBoundingClientRect = () => toDOMRect({top: 10, left: 30, width: 10, height: 10, right: 40, bottom: 20});
				middleLeft.getBoundingClientRect = () => toDOMRect({top: 20, left: 10, width: 10, height: 10, right: 20, bottom: 30});
				middleCenter.getBoundingClientRect = () => toDOMRect({top: 20, left: 20, width: 10, height: 10, right: 30, bottom: 30});
				middleRight.getBoundingClientRect = () => toDOMRect({top: 20, left: 30, width: 10, height: 10, right: 40, bottom: 30});
				bottomLeft.getBoundingClientRect = () => toDOMRect({top: 30, left: 10, width: 10, height: 10, right: 20, bottom: 40});
				bottomCenter.getBoundingClientRect = () => toDOMRect({top: 30, left: 20, width: 10, height: 10, right: 30, bottom: 40});
				bottomRight.getBoundingClientRect = () => toDOMRect({top: 30, left: 30, width: 10, height: 10, right: 40, bottom: 40});

				expect(safeTarget(
					getTargetByDirectionFromElement('down', beforeGrid),
					t => t.id
				)).toBe('bottom-right');
			}
		));

		test(
			'should follow the leaveFor config when no target is found within the container in the given direction',
			testScenario(
				scenarios.grid,
				(root) => {
					configureContainer('grid', {
						restrict: 'none',
						leaveFor: {
							up: '#after-grid'
						}
					});

					const gridContainer = queryEl(root, '[data-spotlight-id="grid"]');
					const beforeGrid = queryEl(root, '#before-grid');
					const afterGrid = queryEl(root, '#after-grid');
					const topLeft = queryEl(root, '#top-left');
					const topCenter = queryEl(root, '#top-center');
					const topRight = queryEl(root, '#top-right');
					const middleLeft = queryEl(root, '#middle-left');
					const middleCenter = queryEl(root, '#middle-center');
					const middleRight = queryEl(root, '#middle-right');
					const bottomLeft = queryEl(root, '#bottom-left');
					const bottomCenter = queryEl(root, '#bottom-center');
					const bottomRight = queryEl(root, '#bottom-right');

					// Mock all bounding rects
					beforeGrid.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 30, height: 10, right: 40, bottom: 10});
					gridContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 30, height: 30, right: 40, bottom: 40});
					afterGrid.getBoundingClientRect = () => toDOMRect({top: 40, left: 10, width: 30, height: 10, right: 40, bottom: 50});
					topLeft.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
					topCenter.getBoundingClientRect = () => toDOMRect({top: 10, left: 20, width: 10, height: 10, right: 30, bottom: 20});
					topRight.getBoundingClientRect = () => toDOMRect({top: 10, left: 30, width: 10, height: 10, right: 40, bottom: 20});
					middleLeft.getBoundingClientRect = () => toDOMRect({top: 20, left: 10, width: 10, height: 10, right: 20, bottom: 30});
					middleCenter.getBoundingClientRect = () => toDOMRect({top: 20, left: 20, width: 10, height: 10, right: 30, bottom: 30});
					middleRight.getBoundingClientRect = () => toDOMRect({top: 20, left: 30, width: 10, height: 10, right: 40, bottom: 30});
					bottomLeft.getBoundingClientRect = () => toDOMRect({top: 30, left: 10, width: 10, height: 10, right: 20, bottom: 40});
					bottomCenter.getBoundingClientRect = () => toDOMRect({top: 30, left: 20, width: 10, height: 10, right: 30, bottom: 40});
					bottomRight.getBoundingClientRect = () => toDOMRect({top: 30, left: 30, width: 10, height: 10, right: 40, bottom: 40});

					expect(safeTarget(
						getTargetByDirectionFromElement('up', topCenter),
						t => t.id
					)).toBe('after-grid');
				}
			)
		);

		test(
			'should not follow the leaveFor config when a target is found within the container in the given direction',
			testScenario(
				scenarios.grid,
				(root) => {
					configureContainer('grid', {
						restrict: 'none',
						leaveFor: {
							up: '#after-grid'
						}
					});

					const gridContainer = queryEl(root, '[data-spotlight-id="grid"]');
					const beforeGrid = queryEl(root, '#before-grid');
					const afterGrid = queryEl(root, '#after-grid');
					const topLeft = queryEl(root, '#top-left');
					const topCenter = queryEl(root, '#top-center');
					const topRight = queryEl(root, '#top-right');
					const middleLeft = queryEl(root, '#middle-left');
					const middleCenter = queryEl(root, '#middle-center');
					const middleRight = queryEl(root, '#middle-right');
					const bottomLeft = queryEl(root, '#bottom-left');
					const bottomCenter = queryEl(root, '#bottom-center');
					const bottomRight = queryEl(root, '#bottom-right');

					// Mock all bounding rects
					beforeGrid.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 30, height: 10, right: 40, bottom: 10});
					gridContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 30, height: 30, right: 40, bottom: 40});
					afterGrid.getBoundingClientRect = () => toDOMRect({top: 40, left: 10, width: 30, height: 10, right: 40, bottom: 50});
					topLeft.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
					topCenter.getBoundingClientRect = () => toDOMRect({top: 10, left: 20, width: 10, height: 10, right: 30, bottom: 20});
					topRight.getBoundingClientRect = () => toDOMRect({top: 10, left: 30, width: 10, height: 10, right: 40, bottom: 20});
					middleLeft.getBoundingClientRect = () => toDOMRect({top: 20, left: 10, width: 10, height: 10, right: 20, bottom: 30});
					middleCenter.getBoundingClientRect = () => toDOMRect({top: 20, left: 20, width: 10, height: 10, right: 30, bottom: 30});
					middleRight.getBoundingClientRect = () => toDOMRect({top: 20, left: 30, width: 10, height: 10, right: 40, bottom: 30});
					bottomLeft.getBoundingClientRect = () => toDOMRect({top: 30, left: 10, width: 10, height: 10, right: 20, bottom: 40});
					bottomCenter.getBoundingClientRect = () => toDOMRect({top: 30, left: 20, width: 10, height: 10, right: 30, bottom: 40});
					bottomRight.getBoundingClientRect = () => toDOMRect({top: 30, left: 30, width: 10, height: 10, right: 40, bottom: 40});

					expect(safeTarget(
						getTargetByDirectionFromElement('up', middleCenter),
						t => t.id
					)).toBe('top-center');
				}
			)
		);

		test(
			'should not follow the leaveFor config when the selector does not match an element',
			testScenario(
				scenarios.grid,
				(root) => {
					configureContainer('grid', {
						restrict: 'none',
						leaveFor: {
							up: '#does-not-exist'
						}
					});

					const gridContainer = queryEl(root, '[data-spotlight-id="grid"]');
					const beforeGrid = queryEl(root, '#before-grid');
					const afterGrid = queryEl(root, '#after-grid');
					const topLeft = queryEl(root, '#top-left');
					const topCenter = queryEl(root, '#top-center');
					const topRight = queryEl(root, '#top-right');
					const middleLeft = queryEl(root, '#middle-left');
					const middleCenter = queryEl(root, '#middle-center');
					const middleRight = queryEl(root, '#middle-right');
					const bottomLeft = queryEl(root, '#bottom-left');
					const bottomCenter = queryEl(root, '#bottom-center');
					const bottomRight = queryEl(root, '#bottom-right');

					// Mock all bounding rects
					beforeGrid.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 30, height: 10, right: 40, bottom: 10});
					gridContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 30, height: 30, right: 40, bottom: 40});
					afterGrid.getBoundingClientRect = () => toDOMRect({top: 40, left: 10, width: 30, height: 10, right: 40, bottom: 50});
					topLeft.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
					topCenter.getBoundingClientRect = () => toDOMRect({top: 10, left: 20, width: 10, height: 10, right: 30, bottom: 20});
					topRight.getBoundingClientRect = () => toDOMRect({top: 10, left: 30, width: 10, height: 10, right: 40, bottom: 20});
					middleLeft.getBoundingClientRect = () => toDOMRect({top: 20, left: 10, width: 10, height: 10, right: 20, bottom: 30});
					middleCenter.getBoundingClientRect = () => toDOMRect({top: 20, left: 20, width: 10, height: 10, right: 30, bottom: 30});
					middleRight.getBoundingClientRect = () => toDOMRect({top: 20, left: 30, width: 10, height: 10, right: 40, bottom: 30});
					bottomLeft.getBoundingClientRect = () => toDOMRect({top: 30, left: 10, width: 10, height: 10, right: 20, bottom: 40});
					bottomCenter.getBoundingClientRect = () => toDOMRect({top: 30, left: 20, width: 10, height: 10, right: 30, bottom: 40});
					bottomRight.getBoundingClientRect = () => toDOMRect({top: 30, left: 30, width: 10, height: 10, right: 40, bottom: 40});

					expect(safeTarget(
						getTargetByDirectionFromElement('up', topCenter),
						t => t.id
					)).toBe('before-grid');
				}
			)
		);

		test('should ignore empty containers', testScenario(
			scenarios.emptyContainer,
			(root) => {
				configureContainer('empty-container');

				const emptyContainer = queryEl(root, '[data-spotlight-id="empty-container"]');
				const above = queryEl(root, '#above');
				const below = queryEl(root, '#below');

				// Mock all bounding rects
				above.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 10, height: 10, right: 20, bottom: 10});
				emptyContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
				below.getBoundingClientRect = () => toDOMRect({top: 30, left: 0, width: 10, height: 10, right: 10, bottom: 40});

				expect(safeTarget(
					getTargetByDirectionFromElement('down', above),
					t => t.id
				)).toBe('below');
			}
		));

		test('should ignore overlapping empty containers', testScenario(
			scenarios.emptyContainerOverlap,
			(root) => {
				configureContainer('empty-container');

				const emptyContainer = queryEl(root, '[data-spotlight-id="empty-container"]');
				const above = queryEl(root, '#above');
				const below = queryEl(root, '#below');

				// Mock all bounding rects
				above.getBoundingClientRect = () => toDOMRect({top: 5, left: 10, width: 10, height: 10, right: 20, bottom: 15});
				emptyContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
				below.getBoundingClientRect = () => toDOMRect({top: 30, left: 0, width: 10, height: 10, right: 10, bottom: 40});

				expect(safeTarget(
					getTargetByDirectionFromElement('down', above),
					t => t.id
				)).toBe('below');
			}
		));

		test('should return to the source element when rememberSource is set', testScenario(
			scenarios.rememberSource,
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

				expect(safeTarget(getTargetByDirectionFromElement('right', b), t => t.id)).toBe('c');
				// Geometry prefers A, which is closer to C's center than B is.
				expect(safeTarget(getTargetByDirectionFromElement('left', c), t => t.id)).toBe('a');

				setContainerPreviousTarget('columns', 'right', c, b);

				expect(safeTarget(getTargetByDirectionFromElement('left', c), t => t.id)).toBe('b');
			}
		));
	});

	describe('#getTargetByDirectionFromPosition', () => {
		test('should find target within container', testScenario(
			scenarios.grid,
			(root) => {
				configureContainer('grid');

				const middleCenter = queryEl(root, '#middle-center');
				const topCenter = queryEl(root, '#top-center');
				const bottomCenter = queryEl(root, '#bottom-center');
				const middleLeft = queryEl(root, '#middle-left');
				const middleRight = queryEl(root, '#middle-right');

				middleCenter.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10});
				topCenter.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 10, height: 10});
				bottomCenter.getBoundingClientRect = () => toDOMRect({top: 20, left: 10, width: 10, height: 10});
				middleLeft.getBoundingClientRect = () => toDOMRect({top: 10, left: 0, width: 10, height: 10});
				middleRight.getBoundingClientRect = () => toDOMRect({top: 10, left: 20, width: 10, height: 10});

				const centerRect = queryEl(root, '#middle-center').getBoundingClientRect();

				const center = {
					x: centerRect.left + centerRect.width / 2,
					y: centerRect.top + centerRect.height / 2
				};

				expect(safeTarget(
					getTargetByDirectionFromPosition('up', center, 'grid'),
					t => t.id
				)).toBe('top-center');

				expect(safeTarget(
					getTargetByDirectionFromPosition('down', center, 'grid'),
					t => t.id
				)).toBe('bottom-center');

				expect(safeTarget(
					getTargetByDirectionFromPosition('left', center, 'grid'),
					t => t.id
				)).toBe('middle-left');

				expect(safeTarget(
					getTargetByDirectionFromPosition('right', center, 'grid'),
					t => t.id
				)).toBe('middle-right');
			}
		));

		test(
			'should keep the same target when at bounds of container with restrict="self-only"',
			testScenario(
				scenarios.grid,
				(root) => {
					configureContainer('grid', {
						restrict: 'self-only'
					});

					const topCenter = queryEl(root, '#top-center');

					topCenter.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 10, height: 10});

					const rect = queryEl(root, '#top-center').getBoundingClientRect();
					const topCenterOfGrid = {
						x: rect.left + rect.width / 2,
						y: rect.top
					};

					expect(safeTarget(
						getTargetByDirectionFromPosition('up', topCenterOfGrid, 'grid'),
						t => t.id
					)).toBe('top-left');
				}
			)
		);

		test(
			'should not find a target outside of container when restrict is not set',
			testScenario(
				scenarios.grid,
				(root) => {
					configureContainer('grid', {
						restrict: 'none'
					});

					const gridContainer = queryEl(root, '[data-spotlight-id="grid"]');
					const beforeGrid = queryEl(root, '#before-grid');
					const topLeft = queryEl(root, '#top-left');
					const topCenter = queryEl(root, '#top-center');
					const topRight = queryEl(root, '#top-right');
					const middleLeft = queryEl(root, '#middle-left');
					const middleCenter = queryEl(root, '#middle-center');
					const middleRight = queryEl(root, '#middle-right');
					const bottomLeft = queryEl(root, '#bottom-left');
					const bottomCenter = queryEl(root, '#bottom-center');
					const bottomRight = queryEl(root, '#bottom-right');

					// Mock all bounding rects
					beforeGrid.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 30, height: 10, right: 40, bottom: 10});
					gridContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 30, height: 30, right: 40, bottom: 40});
					topLeft.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
					topCenter.getBoundingClientRect = () => toDOMRect({top: 10, left: 20, width: 10, height: 10, right: 30, bottom: 20});
					topRight.getBoundingClientRect = () => toDOMRect({top: 10, left: 30, width: 10, height: 10, right: 40, bottom: 20});
					middleLeft.getBoundingClientRect = () => toDOMRect({top: 20, left: 10, width: 10, height: 10, right: 20, bottom: 30});
					middleCenter.getBoundingClientRect = () => toDOMRect({top: 20, left: 20, width: 10, height: 10, right: 30, bottom: 30});
					middleRight.getBoundingClientRect = () => toDOMRect({top: 20, left: 30, width: 10, height: 10, right: 40, bottom: 30});
					bottomLeft.getBoundingClientRect = () => toDOMRect({top: 30, left: 10, width: 10, height: 10, right: 20, bottom: 40});
					bottomCenter.getBoundingClientRect = () => toDOMRect({top: 30, left: 20, width: 10, height: 10, right: 30, bottom: 40});
					bottomRight.getBoundingClientRect = () => toDOMRect({top: 30, left: 30, width: 10, height: 10, right: 40, bottom: 40});

					const rect = topCenter.getBoundingClientRect();
					const topCenterOfGrid = {
						x: rect.left + rect.width / 2,
						y: rect.top
					};

					expect(safeTarget(
						getTargetByDirectionFromPosition('up', topCenterOfGrid, 'grid'),
						t => t.id
					)).toBe('before-grid');
				}
			)
		);

		test('should cascade into unrestricted subcontainers', testScenario(
			scenarios.grid,
			(root) => {
				configureContainer('grid', {
					restrict: 'none'
				});

				const gridContainer = queryEl(root, '[data-spotlight-id="grid"]');
				const beforeGrid = queryEl(root, '#before-grid');
				const topLeft = queryEl(root, '#top-left');
				const topCenter = queryEl(root, '#top-center');
				const topRight = queryEl(root, '#top-right');
				const middleLeft = queryEl(root, '#middle-left');
				const middleCenter = queryEl(root, '#middle-center');
				const middleRight = queryEl(root, '#middle-right');
				const bottomLeft = queryEl(root, '#bottom-left');
				const bottomCenter = queryEl(root, '#bottom-center');
				const bottomRight = queryEl(root, '#bottom-right');

				// Mock all bounding rects
				beforeGrid.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 30, height: 10, right: 40, bottom: 10});
				gridContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 30, height: 30, right: 40, bottom: 40});
				topLeft.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
				topCenter.getBoundingClientRect = () => toDOMRect({top: 10, left: 20, width: 10, height: 10, right: 30, bottom: 20});
				topRight.getBoundingClientRect = () => toDOMRect({top: 10, left: 30, width: 10, height: 10, right: 40, bottom: 20});
				middleLeft.getBoundingClientRect = () => toDOMRect({top: 20, left: 10, width: 10, height: 10, right: 20, bottom: 30});
				middleCenter.getBoundingClientRect = () => toDOMRect({top: 20, left: 20, width: 10, height: 10, right: 30, bottom: 30});
				middleRight.getBoundingClientRect = () => toDOMRect({top: 20, left: 30, width: 10, height: 10, right: 40, bottom: 30});
				bottomLeft.getBoundingClientRect = () => toDOMRect({top: 30, left: 10, width: 10, height: 10, right: 20, bottom: 40});
				bottomCenter.getBoundingClientRect = () => toDOMRect({top: 30, left: 20, width: 10, height: 10, right: 30, bottom: 40});
				bottomRight.getBoundingClientRect = () => toDOMRect({top: 30, left: 30, width: 10, height: 10, right: 40, bottom: 40});

				const rect = topCenter.getBoundingClientRect();
				const aboveCenterOfGrid = {
					x: rect.left + rect.width / 2,
					y: rect.top - 1
				};

				expect(safeTarget(
					getTargetByDirectionFromPosition('down', aboveCenterOfGrid, rootContainerId),
					t => t.id
				)).toBe('top-center');
			}
		));

		test('should ignore enterTo config of restricted subcontainers', testScenario(
			scenarios.grid,
			(root) => {
				configureContainer('grid', {
					restrict: 'none',
					enterTo: 'default-element',
					defaultElement: '#bottom-right'
				});

				const gridContainer = queryEl(root, '[data-spotlight-id="grid"]');
				const beforeGrid = queryEl(root, '#before-grid');
				const topLeft = queryEl(root, '#top-left');
				const topCenter = queryEl(root, '#top-center');
				const topRight = queryEl(root, '#top-right');
				const middleLeft = queryEl(root, '#middle-left');
				const middleCenter = queryEl(root, '#middle-center');
				const middleRight = queryEl(root, '#middle-right');
				const bottomLeft = queryEl(root, '#bottom-left');
				const bottomCenter = queryEl(root, '#bottom-center');
				const bottomRight = queryEl(root, '#bottom-right');

				// Mock all bounding rects
				beforeGrid.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 30, height: 10, right: 40, bottom: 10});
				gridContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 30, height: 30, right: 40, bottom: 40});
				topLeft.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
				topCenter.getBoundingClientRect = () => toDOMRect({top: 10, left: 20, width: 10, height: 10, right: 30, bottom: 20});
				topRight.getBoundingClientRect = () => toDOMRect({top: 10, left: 30, width: 10, height: 10, right: 40, bottom: 20});
				middleLeft.getBoundingClientRect = () => toDOMRect({top: 20, left: 10, width: 10, height: 10, right: 20, bottom: 30});
				middleCenter.getBoundingClientRect = () => toDOMRect({top: 20, left: 20, width: 10, height: 10, right: 30, bottom: 30});
				middleRight.getBoundingClientRect = () => toDOMRect({top: 20, left: 30, width: 10, height: 10, right: 40, bottom: 30});
				bottomLeft.getBoundingClientRect = () => toDOMRect({top: 30, left: 10, width: 10, height: 10, right: 20, bottom: 40});
				bottomCenter.getBoundingClientRect = () => toDOMRect({top: 30, left: 20, width: 10, height: 10, right: 30, bottom: 40});
				bottomRight.getBoundingClientRect = () => toDOMRect({top: 30, left: 30, width: 10, height: 10, right: 40, bottom: 40});

				const rect = topCenter.getBoundingClientRect();
				const aboveCenterOfGrid = {
					x: rect.left + rect.width / 2,
					y: rect.top - 1
				};

				expect(safeTarget(
					getTargetByDirectionFromPosition('down', aboveCenterOfGrid, rootContainerId),
					t => t.id
				)).toBe('top-center');
			}
		));

		test('should find target within container from floating element', testScenario(
			scenarios.overlap,
			(root) => {
				configureContainer('grid', {
					enterTo: 'default-element',
					defaultElement: '#bottom-right'
				});

				const gridContainer = queryEl(root, '[data-spotlight-id="grid"]');
				const overlap = queryEl(root, '#over-middle-center');
				const topLeft = queryEl(root, '#top-left');
				const topCenter = queryEl(root, '#top-center');
				const topRight = queryEl(root, '#top-right');
				const middleLeft = queryEl(root, '#middle-left');
				const middleCenter = queryEl(root, '#middle-center');
				const middleRight = queryEl(root, '#middle-right');
				const bottomLeft = queryEl(root, '#bottom-left');
				const bottomCenter = queryEl(root, '#bottom-center');
				const bottomRight = queryEl(root, '#bottom-right');

				// Mock all bounding rects
				gridContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 30, height: 30, right: 40, bottom: 40});
				topLeft.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
				topCenter.getBoundingClientRect = () => toDOMRect({top: 10, left: 20, width: 10, height: 10, right: 30, bottom: 20});
				topRight.getBoundingClientRect = () => toDOMRect({top: 10, left: 30, width: 10, height: 10, right: 40, bottom: 20});
				middleLeft.getBoundingClientRect = () => toDOMRect({top: 20, left: 10, width: 10, height: 10, right: 20, bottom: 30});
				middleCenter.getBoundingClientRect = () => toDOMRect({top: 20, left: 20, width: 10, height: 10, right: 30, bottom: 30});
				middleRight.getBoundingClientRect = () => toDOMRect({top: 20, left: 30, width: 10, height: 10, right: 40, bottom: 30});
				bottomLeft.getBoundingClientRect = () => toDOMRect({top: 30, left: 10, width: 10, height: 10, right: 20, bottom: 40});
				bottomCenter.getBoundingClientRect = () => toDOMRect({top: 30, left: 20, width: 10, height: 10, right: 30, bottom: 40});
				bottomRight.getBoundingClientRect = () => toDOMRect({top: 30, left: 30, width: 10, height: 10, right: 40, bottom: 40});
				// Overlap is floating over middle-center
				overlap.getBoundingClientRect = () => toDOMRect({top: 22, left: 25, width: 1, height: 1, right: 26, bottom: 23});

				const {left: x, top: y} = overlap.getBoundingClientRect();

				expect(safeTarget(
					getTargetByDirectionFromPosition('down', {x, y}, rootContainerId),
					t => t.id
				)).toBe('middle-center');
			}
		));

		test(
			'should ignore targets outside the bounds of an overflow container',
			testScenario(
				scenarios.overflow,
				(root) => {
					configureContainer('overflow-container', {
						overflow: true
					});

					const overflowContainer = queryEl(root, '[data-spotlight-id="overflow-container"]');
					const element = queryEl(root, '#outside-overflow');
					const overflowAbove = queryEl(root, '#overflow-above');
					const overflowBelow = queryEl(root, '#overflow-below');
					const overflowWithin = queryEl(root, '#overflow-within');

					// Mock all bounding rects
					overflowContainer.getBoundingClientRect = () => toDOMRect({top: 50, left: 10, width: 30, height: 30, right: 40, bottom: 80});
					element.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
					overflowAbove.getBoundingClientRect = () => toDOMRect({top: 30, left: 10, width: 10, height: 10, right: 20, bottom: 40});
					overflowWithin.getBoundingClientRect = () => toDOMRect({top: 55, left: 10, width: 10, height: 10, right: 20, bottom: 65});
					overflowBelow.getBoundingClientRect = () => toDOMRect({top: 85, left: 10, width: 10, height: 10, right: 20, bottom: 95});

					const {left: x, top: y} = element.getBoundingClientRect();

					expect(safeTarget(
						getTargetByDirectionFromPosition('down', {x:x + 15, y:y + 35}, rootContainerId), // position is inside #outside-overflow
						t => t.id
					)).toBe('overflow-within');
				}
			)
		);

		test(
			'should find target within container larger than overflow container',
			testScenario(
				scenarios.overflowLargeSubContainer,
				(root) => {
					configureContainer('overflow-container', {
						overflow: true
					});
					configureContainer('inside', {
						enterTo: null
					});

					const overflowContainer = queryEl(root, '[data-spotlight-id="overflow-container"]');
					const insideContainer = queryEl(root, '[data-spotlight-id="inside"]');
					const element = queryEl(root, '#outside-overflow');
					const inLargeContainer = queryEl(root, '#in-large-container');
					const belowLargeContainer = queryEl(root, '#below-large-container');

					// Mock all bounding rects
					overflowContainer.getBoundingClientRect = () => toDOMRect({top: 50, left: 10, width: 40, height: 40, right: 50, bottom: 90});
					insideContainer.getBoundingClientRect = () => toDOMRect({top: 40, left: 15, width: 30, height: 60, right: 45, bottom: 100});
					element.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
					inLargeContainer.getBoundingClientRect = () => toDOMRect({top: 60, left: 20, width: 10, height: 10, right: 30, bottom: 70});
					belowLargeContainer.getBoundingClientRect = () => toDOMRect({top: 110, left: 10, width: 10, height: 10, right: 20, bottom: 120});

					const {left: x, top: y} = element.getBoundingClientRect();

					expect(safeTarget(
						getTargetByDirectionFromPosition('down', {x: x + 5, y: y + 5}, rootContainerId), // position is inside #outside-overflow
						t => t.id
					)).toBe('in-large-container');
				}
			)
		);

		test(
			'should find target out of bounds of overflow container from within container',
			testScenario(
				scenarios.overflow,
				(root) => {
					configureContainer('overflow-container', {
						overflow: true
					});

					const overflowContainer = queryEl(root, '[data-spotlight-id="overflow-container"]');
					const overflowAbove = queryEl(root, '#overflow-above');
					const overflowBelow = queryEl(root, '#overflow-below');
					const overflowWithin = queryEl(root, '#overflow-within');

					// Mock all bounding rects
					overflowContainer.getBoundingClientRect = () => toDOMRect({top: 110, left: 10, width: 30, height: 30, right: 40, bottom: 140});
					overflowAbove.getBoundingClientRect = () => toDOMRect({top: 100, left: 10, width: 10, height: 10, right: 20, bottom: 110});
					overflowWithin.getBoundingClientRect = () => toDOMRect({top: 110, left: 10, width: 10, height: 10, right: 20, bottom: 120});
					overflowBelow.getBoundingClientRect = () => toDOMRect({top: 140, left: 10, width: 10, height: 10, right: 20, bottom: 150});

					const {left, width, top, height} = overflowWithin.getBoundingClientRect();
					const x = left + width / 2;
					const y = top + height / 2;

					expect(safeTarget(
						getTargetByDirectionFromPosition('down', {x, y: y + 1}, rootContainerId),
						t => t.id
					)).toBe('overflow-below');

					expect(safeTarget(
						getTargetByDirectionFromPosition('up', {x, y: y - 1}, rootContainerId),
						t => t.id
					)).toBe('overflow-above');
				}
			)
		);

		test('should ignore empty containers', testScenario(
			scenarios.emptyContainer,
			(root) => {
				configureContainer('empty-container');

				const emptyContainer = queryEl(root, '[data-spotlight-id="empty-container"]');
				const above = queryEl(root, '#above');
				const below = queryEl(root, '#below');

				// Mock all bounding rects
				above.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 10, height: 10, right: 20, bottom: 10});
				emptyContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
				below.getBoundingClientRect = () => toDOMRect({top: 30, left: 0, width: 10, height: 10, right: 10, bottom: 40});

				const {left, width, top, height} = above.getBoundingClientRect();
				const x = left + width / 2;
				const y = top + height - 1; // just inside the bottom of 'above'

				expect(safeTarget(
					getTargetByDirectionFromPosition('down', {x, y}, rootContainerId),
					t => t.id
				)).toBe('below');
			}
		));

		test('should ignore overlapping empty containers', testScenario(
			scenarios.emptyContainer,
			(root) => {
				configureContainer('empty-container');

				const emptyContainer = queryEl(root, '[data-spotlight-id="empty-container"]');
				const above = queryEl(root, '#above');
				const below = queryEl(root, '#below');

				// Mock all bounding rects
				above.getBoundingClientRect = () => toDOMRect({top: 0, left: 10, width: 10, height: 10, right: 20, bottom: 10});
				emptyContainer.getBoundingClientRect = () => toDOMRect({top: 10, left: 10, width: 10, height: 10, right: 20, bottom: 20});
				below.getBoundingClientRect = () => toDOMRect({top: 30, left: 0, width: 10, height: 10, right: 10, bottom: 40});

				const {left, width, top, height} = above.getBoundingClientRect();
				const x = left + width / 2;
				const y = top + height + 1; // just inside the empty container

				expect(safeTarget(
					getTargetByDirectionFromPosition('down', {x, y}, rootContainerId),
					t => t.id
				)).toBe('below');
			}
		));
	});

	describe('#directional visibility across containers', () => {
		test('should skip invisible target in another container and select a visible one', testScenario(
			scenarios.overflow,
			(root) => {
				configureContainer('overflow-container', {overflow: true});

				const overflowContainer = queryEl(root, `[${containerAttribute}='overflow-container']`);
				const outside = queryEl(root, '#outside-overflow');
				const above = queryEl(root, '#overflow-above');
				const within = queryEl(root, '#overflow-within');
				const below = queryEl(root, '#overflow-below');

				overflowContainer.getBoundingClientRect = () => toDOMRect({top: 0, left: 0, bottom: 30, right: 30, width: 30, height: 30});
				outside.getBoundingClientRect = () => toDOMRect({top: -20, left: 0, bottom: -10, right: 10, width: 10, height: 10});
				above.getBoundingClientRect = () => toDOMRect({top: -10, left: 0, bottom: -5, right: 10, width: 10, height: 10});
				within.getBoundingClientRect = () => toDOMRect({top: 0, left: 0, bottom: 10, right: 10, width: 10, height: 10});
				below.getBoundingClientRect = () => toDOMRect({top: 30, left: 0, bottom: 40, right: 10, width: 10, height: 10});

				const {left, right, top, bottom} = outside.getBoundingClientRect();
				const x = (left + right) / 2;
				const y = (top + bottom) / 2;

				const expected = 'overflow-within';
				const actualFromPosition = safeTarget(
					getTargetByDirectionFromPosition('down', {x, y}, rootContainerId),
					t => t.id
				);

				const actualFromElement = safeTarget(
					getTargetByDirectionFromElement('down', outside),
					t => t.id
				);

				expect(actualFromPosition).toBe(expected);
				expect(actualFromElement).toBe(expected);
			}
		));
	});

	describe('directional overrides', () => {
		// Gives the grid elements and the elements around it a layout
		const layOut = (root) => {
			const rects = {
				'before-grid': {top: -20, left: 0, width: 30, height: 10},
				'top-center': {top: 0, left: 10, width: 10, height: 10},
				'middle-center': {top: 10, left: 10, width: 10, height: 10},
				'bottom-center': {top: 20, left: 10, width: 10, height: 10},
				'after-grid': {top: 40, left: 0, width: 30, height: 10}
			};
			Object.keys(rects).forEach((id) => {
				const {top, left, width, height} = rects[id];
				root.querySelector('#' + id).getBoundingClientRect = () => ({top, left, width, height, right: left + width, bottom: top + height});
			});
		};

		test('should go to the element of a `data-spot-<direction>` selector instead of the nearest one', testScenario(
			scenarios.grid,
			(root) => {
				configureContainer('grid');
				layOut(root);
				const center = root.querySelector('#middle-center');
				center.setAttribute('data-spot-down', '#top-center');

				expect(safeTarget(getTargetByDirectionFromElement('down', center), t => t.id)).toBe('top-center');
			}
		));

		test('should leave a container to its `leaveFor` target when there is nothing further in that direction', testScenario(
			scenarios.grid,
			(root) => {
				configureContainer('grid', {leaveFor: {down: '#before-grid'}});
				layOut(root);

				expect(safeTarget(getTargetByDirectionFromElement('down', root.querySelector('#bottom-center')), t => t.id)).toBe('before-grid');
			}
		));

		test('should leave a container to the nearest element outside of it without `leaveFor`', testScenario(
			scenarios.grid,
			(root) => {
				configureContainer('grid');
				layOut(root);

				expect(safeTarget(getTargetByDirectionFromElement('down', root.querySelector('#bottom-center')), t => t.id)).toBe('after-grid');
			}
		));

		test('should not leave a container in a direction its `leaveFor` disallows', testScenario(
			scenarios.grid,
			(root) => {
				configureContainer('grid', {leaveFor: {down: ''}});
				layOut(root);

				expect(getTargetByDirectionFromElement('down', root.querySelector('#bottom-center'))).toBeNull();
			}
		));

		test('should leave a container to its `leaveFor` element when given a node instead of a selector', testScenario(
			scenarios.grid,
			(root) => {
				configureContainer('grid', {leaveFor: {down: root.querySelector('#before-grid')}});
				layOut(root);

				expect(safeTarget(getTargetByDirectionFromElement('down', root.querySelector('#bottom-center')), t => t.id)).toBe('before-grid');
			}
		));
	});

	describe('layout-dependent containers', () => {
		const setRects = (root, rects) => {
			Object.keys(rects).forEach((selector) => {
				const {top, left, width = 10, height = 10} = rects[selector];
				root.querySelector(selector).getBoundingClientRect = () => ({top, left, width, height, right: left + width, bottom: top + height});
			});
		};

		test('should ignore items scrolled out of an overflow container when navigating from an element with `data-spotlight-overflow="ignore"`', testScenario(
			join(
				container({
					[containerAttribute]: 'scroller',
					children: join(
						spottable({id: 'visible-item'}),
						spottable({id: 'paging-control'}),
						// scrolled out of the visible area of the scroller
						spottable({id: 'hidden-item'})
					)
				}),
				spottable({id: 'after-scroller'})
			),
			(root) => {
				configureContainer('scroller', {overflow: true});
				setRects(root, {
					[`[${containerAttribute}="scroller"]`]: {top: 0, left: 0, width: 100, height: 100},
					'#visible-item': {top: 10, left: 0},
					'#paging-control': {top: 50, left: 0},
					'#hidden-item': {top: 120, left: 0},
					'#after-scroller': {top: 150, left: 0}
				});
				const pagingControl = root.querySelector('#paging-control');

				// without the attribute, the nearest item of the same container is used
				expect(safeTarget(getTargetByDirectionFromElement('down', pagingControl), t => t.id)).toBe('hidden-item');

				pagingControl.dataset.spotlightOverflow = 'ignore';
				expect(safeTarget(getTargetByDirectionFromElement('down', pagingControl), t => t.id)).toBe('after-scroller');
			}
		));

		test('should use the bounds of a `partition` container when leaving it', testScenario(
			join(
				container({
					[containerAttribute]: 'tabs',
					children: join(
						spottable({id: 'tab-0'}),
						spottable({id: 'tab-1'})
					)
				}),
				spottable({id: 'content-near'}),
				spottable({id: 'content-far'})
			),
			(root) => {
				// a vertical tab group with content beside its first tab and far away beside its last tab
				configureContainer('tabs');
				setRects(root, {
					[`[${containerAttribute}="tabs"]`]: {top: 0, left: 0, width: 20, height: 100},
					'#tab-0': {top: 0, left: 0, width: 20},
					'#tab-1': {top: 80, left: 0, width: 20},
					'#content-near': {top: 0, left: 30, width: 50},
					'#content-far': {top: 80, left: 300, width: 50}
				});
				const lastTab = root.querySelector('#tab-1');

				// without partition, the content aligned with the focused tab is preferred
				expect(safeTarget(getTargetByDirectionFromElement('right', lastTab), t => t.id)).toBe('content-far');

				// with partition, any content aligned with the tab group is considered aligned
				configureContainer('tabs', {partition: true});
				expect(safeTarget(getTargetByDirectionFromElement('right', lastTab), t => t.id)).toBe('content-near');
			}
		));
	});

	describe('#getNearestTargetFromPosition', () => {
		afterEach(() => {
			delete document.elementFromPoint;
		});

		test('should return the spottable element under the position', testScenario(
			scenarios.nonSpottableInContainer,
			(root) => {
				const inFirst = root.querySelector('#in-first');
				document.elementFromPoint = jest.fn(() => inFirst);

				expect(getNearestTargetFromPosition({x: 5, y: 5}, rootContainerId)).toBe(inFirst);
			}
		));

		test('should return the closest spottable element in the container when there is none under the position', testScenario(
			scenarios.grid,
			(root) => {
				configureContainer('grid');
				document.elementFromPoint = jest.fn(() => null);
				const topLeft = root.querySelector('#top-left');
				const bottomRight = root.querySelector('#bottom-right');
				topLeft.getBoundingClientRect = () => ({top: 0, left: 0, width: 10, height: 10, right: 10, bottom: 10});
				bottomRight.getBoundingClientRect = () => ({top: 100, left: 100, width: 10, height: 10, right: 110, bottom: 110});

				// Closer to the bottom right element
				expect(getNearestTargetFromPosition({x: 90, y: 90}, 'grid')).toBe(bottomRight);
			}
		));
	});
});
