import Registry from '@enact/core/internal/Registry';
import {fireEvent, render, screen} from '@testing-library/react';
import {useEffect} from 'react';

import {ResizeContext} from '../Resizable';
import useResize from '../useResize';

describe('useResize', () => {
	let data: any;

	const DivComponent = (props: Record<string, any>) => {
		useEffect(() => {
			data = props;
		}, [props]);

		return <div data-testid="component" />;
	};

	const ResizeButtonWithHook = (props: Record<string, any>) => {
		const handlers = useResize(props, {resize: 'onClick'});
		return <DivComponent {...handlers}>{props.children}</DivComponent>;
	};

	describe('config', () => {
		test('should pass \'onClick\' handler to the wrapped component', () => {
			const resizeRegistry = Registry.create(() => {});
			render(
				<ResizeContext value={resizeRegistry.register}>
					<ResizeButtonWithHook />
				</ResizeContext>
			);

			expect(data).toHaveProperty('onClick');

			const expected = 'function';
			const actual = typeof data.onClick;

			expect(actual).toBe(expected);
		});
	});

	describe('resize event', () => {
		const ResizeButton = (props) => {
			const handlers = useResize(props, {filter: props.filter, resize: 'onClick'});
			return <button {...handlers} data-testid="button" />;
		};

		test('should forward the resize event and ask the container to invalidate its bounds', () => {
			const handleRegistry = jest.fn();
			const handleClick = jest.fn();
			const resizeRegistry = Registry.create(handleRegistry);
			render(
				<ResizeContext value={resizeRegistry.register}>
					<ResizeButton onClick={handleClick} />
				</ResizeContext>
			);

			fireEvent.click(screen.getByTestId('button'));

			expect(handleClick).toHaveBeenCalled();
			expect(handleRegistry).toHaveBeenCalledWith({action: 'invalidateBounds'}, expect.any(Function));
		});

		test('should not ask the container to invalidate its bounds when the filter rejects the event', () => {
			const handleRegistry = jest.fn();
			const resizeRegistry = Registry.create(handleRegistry);
			render(
				<ResizeContext value={resizeRegistry.register}>
					<ResizeButton filter={() => false} />
				</ResizeContext>
			);

			fireEvent.click(screen.getByTestId('button'));

			expect(handleRegistry).not.toHaveBeenCalledWith({action: 'invalidateBounds'}, expect.anything());
		});

		test('should forward the resize event without a resize container', () => {
			const handleClick = jest.fn();
			render(<ResizeButton onClick={handleClick} />);

			fireEvent.click(screen.getByTestId('button'));

			expect(handleClick).toHaveBeenCalled();
		});
	});

	describe('registration', () => {
		const ResizeButton = (props) => {
			const handlers = useResize(props, {resize: 'onClick'});
			return <button {...handlers} data-testid="button" />;
		};

		const createRegister = () => {
			const registry = {
				notify: jest.fn(),
				unregister: jest.fn()
			};
			const register = jest.fn(() => registry);

			return {register, registry};
		};

		test('should register on mount and unregister on unmount', () => {
			const {register, registry} = createRegister();
			const {unmount} = render(
				<ResizeContext value={register}>
					<ResizeButton />
				</ResizeContext>
			);

			expect(register).toHaveBeenCalledTimes(1);
			expect(registry.unregister).not.toHaveBeenCalled();

			unmount();

			expect(register).toHaveBeenCalledTimes(1);
			expect(registry.unregister).toHaveBeenCalledTimes(1);
		});

		test('should unregister from the previous registry when the context value changes', () => {
			const first = createRegister();
			const second = createRegister();
			const {rerender, unmount} = render(
				<ResizeContext value={first.register}>
					<ResizeButton />
				</ResizeContext>
			);

			rerender(
				<ResizeContext value={second.register}>
					<ResizeButton />
				</ResizeContext>
			);

			expect(first.registry.unregister).toHaveBeenCalledTimes(1);
			expect(second.register).toHaveBeenCalledTimes(1);
			expect(second.registry.unregister).not.toHaveBeenCalled();

			fireEvent.click(screen.getByTestId('button'));

			expect(first.registry.notify).not.toHaveBeenCalled();
			expect(second.registry.notify).toHaveBeenCalledWith({action: 'invalidateBounds'});

			unmount();

			expect(first.registry.unregister).toHaveBeenCalledTimes(1);
			expect(second.registry.unregister).toHaveBeenCalledTimes(1);
		});

		test('should not notify the previous registry once the context is removed', () => {
			const {register, registry} = createRegister();
			const {rerender} = render(
				<ResizeContext value={register}>
					<ResizeButton />
				</ResizeContext>
			);

			rerender(
				<ResizeContext value={null}>
					<ResizeButton />
				</ResizeContext>
			);

			expect(registry.unregister).toHaveBeenCalledTimes(1);

			fireEvent.click(screen.getByTestId('button'));

			expect(registry.notify).not.toHaveBeenCalled();
		});

		test('should unmount without error when the container does not return a registry', () => {
			const register = jest.fn();
			const {unmount} = render(
				<ResizeContext value={register}>
					<ResizeButton />
				</ResizeContext>
			);

			fireEvent.click(screen.getByTestId('button'));

			expect(register).toHaveBeenCalledTimes(1);
			expect(() => unmount()).not.toThrow();
		});

		test('should remove an unmounted component from a Registry container', () => {
			const handleRegistry = jest.fn();
			const resizeRegistry = Registry.create(handleRegistry);
			const {unmount} = render(
				<ResizeContext value={resizeRegistry.register}>
					<ResizeButton />
				</ResizeContext>
			);

			// Registry reports both adding and removing an instance with {action: 'register'}
			expect(handleRegistry).toHaveBeenCalledTimes(1);
			const [, instance] = handleRegistry.mock.calls[0];

			unmount();

			expect(handleRegistry).toHaveBeenCalledTimes(2);
			expect(handleRegistry).toHaveBeenLastCalledWith({action: 'register'}, instance);
		});
	});
});
