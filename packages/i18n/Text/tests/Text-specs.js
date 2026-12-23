import '@testing-library/jest-dom';
import {act, render, screen} from '@testing-library/react';
import ilib from 'ilib';
import IString from 'ilib/lib/IString';

import {I18nDecorator} from '../../I18nDecorator';
import {updateLocale} from '../../locale';
import {clearResBundle} from '../../src/resBundle';

import {Text, TextDecorator} from '../Text';

describe('Text', () => {
	beforeAll(() => {
		ilib.data['strings_ko'] = {Go: '이동', 'Go to next page': '다음 페이지로 이동'};
		ilib.data['strings_es'] = {Go: 'Ir', 'Go to next page': 'Ir a la página siguiente'};
	});

	afterAll(() => {
		delete ilib.data['strings_ko'];
		delete ilib.data['strings_es'];
	});

	beforeEach(() => {
		updateLocale('en-US');
		clearResBundle();
	});

	afterEach(() => {
		updateLocale();
		clearResBundle();
	});

	const App = I18nDecorator({sync: true}, ({children}) => <div data-testid="app">{children}</div>);
	const Button = ({children, ...rest}) => <button {...rest}>{children}</button>;

	describe('Text', () => {
		test('should render nothing until the translation is available', async () => {
			render(<App locale="ko-KR"><Text>Go</Text></App>);

			expect(screen.getByTestId('app')).toBeEmptyDOMElement();
			expect(await screen.findByText('이동')).toBeInTheDocument();
		});

		test('should render the original text when it does not have a translation', async () => {
			render(<App locale="ko-KR"><Text>Untranslated</Text></App>);

			expect(await screen.findByText('Untranslated')).toBeInTheDocument();
		});

		test('should update the translation when the locale changes', async () => {
			const {rerender} = render(<App locale="ko-KR"><Text>Go</Text></App>);
			await screen.findByText('이동');

			rerender(<App locale="es-ES"><Text>Go</Text></App>);

			expect(await screen.findByText('Ir')).toBeInTheDocument();
			expect(screen.queryByText('이동')).not.toBeInTheDocument();
		});

		test('should use the last locale when it changes before the translation is available', async () => {
			const pending = [];
			const resolveAll = (callbacks) => act(async () => callbacks.forEach(callback => callback()));
			const spy = jest.spyOn(IString, 'loadPlurals').mockImplementation((sync, locale, params, onLoad) => {
				pending.push(onLoad);
			});

			try {
				const {rerender} = render(<App locale="ko-KR"><Text>Go</Text></App>);
				const outdated = pending.splice(0);
				rerender(<App locale="es-ES"><Text>Go</Text></App>);
				const current = pending.splice(0);

				expect(outdated).not.toHaveLength(0);
				expect(current).not.toHaveLength(0);

				await resolveAll(current);
				expect(screen.getByTestId('app')).toHaveTextContent('Ir');

				// the outdated translation is available last and should be ignored
				await resolveAll(outdated);
				expect(screen.getByTestId('app')).toHaveTextContent('Ir');
			} finally {
				spy.mockRestore();
			}
		});

		test('should translate to the current locale when used outside of I18nDecorator', async () => {
			updateLocale('ko-KR');
			render(<Text>Go</Text>);

			expect(await screen.findByText('이동')).toBeInTheDocument();
		});
	});

	describe('TextDecorator', () => {
		test('should translate string children when `mapPropsToText` is not configured', async () => {
			const TextButton = TextDecorator(Button);
			render(<App locale="ko-KR"><TextButton title="Go">Go</TextButton></App>);

			expect(await screen.findByText('이동')).toBeInTheDocument();

			const button = screen.getByRole('button');

			expect(button).toHaveAttribute('title', 'Go');
			expect(button).not.toHaveAttribute('locale');
		});

		test('should pass non-string children to the wrapped component', () => {
			const TextButton = TextDecorator(Button);
			render(<App locale="ko-KR"><TextButton><i>Go</i></TextButton></App>);

			const button = screen.getByRole('button');

			expect(button).toContainHTML('<i>Go</i>');
			expect(button).not.toHaveAttribute('locale');
		});

		test('should provide the translations via the configured props', async () => {
			const NextButton = TextDecorator({
				mapPropsToText: {
					children: 'Go',
					'aria-label': {text: 'Go to next page'}
				}
			}, Button);
			render(<App locale="ko-KR"><NextButton /></App>);

			// waits for all of the props without a default text to be translated
			expect(screen.queryByRole('button')).not.toBeInTheDocument();

			const button = await screen.findByRole('button');

			expect(button).toHaveTextContent('이동');
			expect(button).toHaveAttribute('aria-label', '다음 페이지로 이동');
		});

		test('should provide the default text until the translation is available', async () => {
			const NextButton = TextDecorator({
				mapPropsToText: {
					children: {text: 'Go', defaultText: 'Loading'}
				}
			}, Button);
			render(<App locale="ko-KR"><NextButton /></App>);

			const button = screen.getByRole('button');

			expect(button).toHaveTextContent('Loading');
			expect(await screen.findByText('이동')).toBe(button);
		});

		test('should ignore props configured without a text', async () => {
			const NextButton = TextDecorator({
				mapPropsToText: {
					children: 'Go',
					title: null,
					'aria-label': {defaultText: 'Next'}
				}
			}, Button);
			render(<App locale="ko-KR"><NextButton title="Next page" /></App>);

			const button = await screen.findByRole('button');

			expect(button).toHaveTextContent('이동');
			expect(button).toHaveAttribute('title', 'Next page');
			expect(button).not.toHaveAttribute('aria-label');
		});
	});
});
