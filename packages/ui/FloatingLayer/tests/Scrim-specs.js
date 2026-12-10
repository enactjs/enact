import '@testing-library/jest-dom';
import {render, screen} from '@testing-library/react';

import Scrim from '../Scrim';

describe('Scrim Specs', () => {
	test('should be translucent by default', () => {
		render(<Scrim data-testid="scrim" />);

		const expected = 'translucent';
		const scrimContainer = screen.getByTestId('scrim');

		expect(scrimContainer).toHaveClass(expected);
	});

	test('should only render 1 translucent scrim at a time', () => {
		render(
			<div data-testid="rootElement">
				<Scrim />
				<Scrim />
				<Scrim />
			</div>
		);

		const childrenElements = screen.getByTestId('rootElement').children;

		const expectedLength = 1;
		expect(childrenElements).toHaveLength(expectedLength);

		const expectedClassname = 'translucent';
		expect(childrenElements[0]).toHaveClass(expectedClassname);
	});

	describe('stacking', () => {
		// Renders a scrim for each id, in order, with an optional type per id
		const ScrimStack = ({ids, types = {}}) => (
			<div data-testid="rootElement">
				{ids.map((id) => <Scrim data-testid={id} key={id} type={types[id]} />)}
			</div>
		);

		const getRenderedIds = () => (
			Array.from(screen.getByTestId('rootElement').children).map((node) => node.dataset.testid)
		);

		test('should show the last mounted translucent scrim', () => {
			render(<ScrimStack ids={['a', 'b', 'c']} />);

			expect(getRenderedIds()).toEqual(['c']);
		});

		test('should show a translucent scrim added later on top of the others', () => {
			const {rerender} = render(<ScrimStack ids={['a']} />);
			rerender(<ScrimStack ids={['a', 'b']} />);

			expect(getRenderedIds()).toEqual(['b']);
		});

		test('should show the next translucent scrim when the top-most one is removed', () => {
			const {rerender} = render(<ScrimStack ids={['a', 'b', 'c']} />);
			rerender(<ScrimStack ids={['a', 'b']} />);

			expect(getRenderedIds()).toEqual(['b']);
		});

		test('should keep the top-most translucent scrim when one below it is removed', () => {
			const {rerender} = render(<ScrimStack ids={['a', 'b', 'c']} />);
			rerender(<ScrimStack ids={['a', 'c']} />);

			expect(getRenderedIds()).toEqual(['c']);

			rerender(<ScrimStack ids={['a']} />);

			expect(getRenderedIds()).toEqual(['a']);
		});

		test('should always show transparent scrims', () => {
			render(<ScrimStack ids={['a', 'b', 'c']} types={{a: 'transparent', b: 'transparent'}} />);

			expect(getRenderedIds()).toEqual(['a', 'b', 'c']);
		});

		test('should show a hidden translucent scrim when it becomes transparent', () => {
			const {rerender} = render(<ScrimStack ids={['a', 'b']} />);
			rerender(<ScrimStack ids={['a', 'b']} types={{a: 'transparent'}} />);

			expect(getRenderedIds()).toEqual(['a', 'b']);
		});

		test('should show the next translucent scrim when the top-most one becomes transparent', () => {
			const {rerender} = render(<ScrimStack ids={['a', 'b', 'c']} />);
			rerender(<ScrimStack ids={['a', 'b', 'c']} types={{c: 'transparent'}} />);

			expect(getRenderedIds()).toEqual(['b', 'c']);
		});

		test('should move a scrim to the top when it becomes translucent again', () => {
			const {rerender} = render(<ScrimStack ids={['a', 'b']} types={{a: 'transparent'}} />);
			rerender(<ScrimStack ids={['a', 'b']} />);

			expect(getRenderedIds()).toEqual(['a']);
		});
	});
});
