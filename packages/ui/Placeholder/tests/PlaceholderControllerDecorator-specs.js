/* global HTMLElement */

import '@testing-library/jest-dom';
import {act, render, screen} from '@testing-library/react';
import {useEffect} from 'react';

import {PlaceholderControllerDecorator, PlaceholderDecorator} from '../../Placeholder';

describe('PlaceholderControllerDecorator', () => {
	let data;

	const DivComponent = (props) => {
		useEffect(() => {
			data = props;
		}, [props]);

		return <div data-testid="component" {...props} />;
	};

	const Component = PlaceholderControllerDecorator(DivComponent);

	describe('config', () => {
		test('should pass \'onScroll\' handler to the wrapped component', () => {
			render(<Component />);

			expect(data).toHaveProperty('onScroll');

			const expected = 'function';
			const actual = typeof data.onScroll;

			expect(actual).toBe(expected);
		});

		test('should not render a withref marker', () => {
			render(<Component />);

			expect(document.querySelector('[data-withref-target]')).toBeNull();
			expect(document.querySelector('[data-withref-id]')).toBeNull();
		});

		test('should measure bounds from the fragment client rects', () => {
			const rect = {bottom: 100, height: 100, left: 0, right: 200, top: 0, width: 200};
			const originalGetClientRects = global.Element.prototype.getClientRects;
			global.Element.prototype.getClientRects = () => [rect];

			const Item = PlaceholderDecorator(() => <div>ready</div>);
			const List = (props) => (
				<div {...props}>
					<Item />
				</div>
			);
			const Controller = PlaceholderControllerDecorator(List);

			render(<Controller />);

			// A zero-height container would leave the placeholder in place. The fragment rect
			// makes the threshold large enough to render the real child.
			expect(screen.getByText('ready')).toBeInTheDocument();

			global.Element.prototype.getClientRects = originalGetClientRects;
		});

		test('should correct a scaled client rect with the layout border box', () => {
			const rect = {bottom: 50, height: 50, left: 0, right: 100, top: 0, width: 100};
			const originalGetClientRects = global.Element.prototype.getClientRects;
			const originalResizeObserver = global.ResizeObserver;
			const offsets = ['offsetTop', 'offsetLeft', 'offsetHeight', 'offsetWidth'];
			const originalOffsets = offsets.map((name) => Object.getOwnPropertyDescriptor(HTMLElement.prototype, name));
			let resizeCallback = null;

			global.Element.prototype.getClientRects = () => [rect];
			Object.defineProperty(HTMLElement.prototype, 'offsetTop', {configurable: true, get: () => 160});
			Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {configurable: true, get: () => 0});
			Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {configurable: true, get: () => 10});
			Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {configurable: true, get: () => 10});
			global.ResizeObserver = class {
				constructor (callback) {
					resizeCallback = callback;
				}
				observe () {}
				unobserve () {}
				disconnect () {}
			};

			try {
				const Item = PlaceholderDecorator(() => <div>ready</div>);
				const List = (props) => (
					<div {...props}>
						<Item />
					</div>
				);
				const Controller = PlaceholderControllerDecorator(List);

				render(
					<div style={{transform: 'scale(0.5)'}}>
						<Controller />
					</div>
				);

				// 50 * 1.5 is below the placeholder, so the scaled estimate must not show it.
				expect(screen.queryByText('ready')).toBeNull();

				act(() => {
					resizeCallback([{}]);
				});

				expect(screen.queryByText('ready')).toBeNull();

				act(() => {
					resizeCallback([{borderBoxSize: [{blockSize: 200, inlineSize: 400}]}]);
				});

				expect(screen.getByText('ready')).toBeInTheDocument();

				act(() => {
					resizeCallback([{borderBoxSize: [{blockSize: 200, inlineSize: 400}]}]);
				});

				expect(screen.getByText('ready')).toBeInTheDocument();
			} finally {
				global.Element.prototype.getClientRects = originalGetClientRects;
				global.ResizeObserver = originalResizeObserver;
				offsets.forEach((name, index) => {
					if (originalOffsets[index]) {
						Object.defineProperty(HTMLElement.prototype, name, originalOffsets[index]);
					}
				});
			}
		});

		// The container size comes from the `bounds` config, so only the item offsets are mocked
		describe('with item offsets', () => {
			const offsets = ['offsetTop', 'offsetLeft', 'offsetHeight', 'offsetWidth'];
			let originalOffsets;

			const mockOffsets = (values) => {
				Object.keys(values).forEach((name) => {
					Object.defineProperty(HTMLElement.prototype, name, {configurable: true, get: () => values[name]});
				});
			};

			const Item = PlaceholderDecorator(() => <div>ready</div>);
			const List = (props) => (
				<div {...props}>
					<Item />
				</div>
			);

			beforeEach(() => {
				originalOffsets = offsets.map((name) => Object.getOwnPropertyDescriptor(HTMLElement.prototype, name));
			});

			afterEach(() => {
				offsets.forEach((name, index) => {
					if (originalOffsets[index]) {
						Object.defineProperty(HTMLElement.prototype, name, originalOffsets[index]);
					}
				});
			});

			test('should keep the placeholder for an item beyond the threshold', () => {
				// threshold = 100 * 1.5 = 150, so an item at 1000 stays a placeholder
				mockOffsets({offsetTop: 1000, offsetLeft: 0, offsetHeight: 100, offsetWidth: 100});

				const Controller = PlaceholderControllerDecorator({bounds: {height: 100, width: 100}}, List);

				render(<Controller />);

				expect(screen.queryByText('ready')).toBeNull();
			});

			test('should use the `bounds` config instead of measuring the container', () => {
				mockOffsets({offsetTop: 1000, offsetLeft: 0, offsetHeight: 100, offsetWidth: 100});

				const Controller = PlaceholderControllerDecorator({bounds: {height: 1000, width: 1000}}, List);

				render(<Controller />);

				expect(screen.getByText('ready')).toBeInTheDocument();
			});

			test('should render the real child once scrolled within the threshold', () => {
				mockOffsets({offsetTop: 1000, offsetLeft: 0, offsetHeight: 100, offsetWidth: 100});

				let handleScroll;
				const ScrollList = ({onScroll, ...rest}) => {
					handleScroll = onScroll;

					return <List {...rest} />;
				};
				const Controller = PlaceholderControllerDecorator({bounds: {height: 100, width: 100}}, ScrollList);

				render(<Controller />);

				expect(screen.queryByText('ready')).toBeNull();

				act(() => {
					handleScroll({scrollLeft: 0, scrollTop: 800});
				});

				expect(screen.getByText('ready')).toBeInTheDocument();
			});

			test('should forward the notify event to the wrapped component\'s handler', () => {
				const handleScroll = jest.fn();
				let notify;
				const ScrollList = ({onScroll, ...rest}) => {
					notify = onScroll;

					return <List {...rest} />;
				};
				const Controller = PlaceholderControllerDecorator(ScrollList);

				render(<Controller onScroll={handleScroll} />);

				act(() => {
					notify({scrollLeft: 0, scrollTop: 10});
				});

				expect(handleScroll).toHaveBeenCalledTimes(1);
				expect(handleScroll.mock.calls[0][0]).toMatchObject({scrollTop: 10});
			});
		});
	});
});
