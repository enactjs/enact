import ilib from 'ilib';

import {updateLocale} from '../../locale';
import {I18n} from '../I18n';

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

describe('I18n', () => {
	let i18n;

	beforeEach(() => {
		updateLocale('en-US');
	});

	afterEach(() => {
		if (i18n) i18n.unload();
		i18n = null;
		updateLocale();
	});

	describe('resources', () => {
		test('should load synchronous resources and provide the result to `onLoad`', () => {
			const resource = jest.fn(({locale}) => 'fonts for ' + locale);
			const onLoad = jest.fn();
			i18n = new I18n({resources: [{resource, onLoad}], sync: true});

			i18n.setContext('ko-KR');

			expect(resource).toHaveBeenCalledWith(expect.objectContaining({locale: 'ko-KR', sync: true}));
			expect(onLoad).toHaveBeenCalledWith('fonts for ko-KR');
		});

		test('should support functions and ignore invalid resources', () => {
			const resource = jest.fn();
			i18n = new I18n({resources: [null, 'fonts.css', {onLoad: jest.fn()}, resource], sync: true});

			i18n.setContext('ko-KR');

			expect(resource).toHaveBeenCalledTimes(1);
			expect(i18n.getSnapshot().locale).toBe('ko-KR');
		});

		test('should wait for all of the asynchronous resources before notifying', async () => {
			const pending = [];
			const createResource = () => ({
				resource: ({onLoad}) => pending.push(onLoad),
				onLoad: jest.fn()
			});
			const first = createResource();
			const second = createResource();
			const listener = jest.fn();

			i18n = new I18n({resources: [first, second], sync: false});
			i18n.subscribe(listener);
			i18n.setContext('en-US');
			i18n.load();

			// resolved in a different order than they were requested
			pending[1]('second');
			await flush();

			expect(second.onLoad).not.toHaveBeenCalled();
			expect(i18n.getSnapshot().loaded).toBe(false);

			pending[0]('first');
			await flush();

			expect(first.onLoad).toHaveBeenCalledWith('first');
			expect(second.onLoad).toHaveBeenCalledWith('second');
			expect(listener).toHaveBeenCalledTimes(1);
			expect(i18n.getSnapshot()).toEqual(expect.objectContaining({loaded: true, locale: 'en-US'}));
		});

		test('should not notify when unloaded before the resources are available', async () => {
			let resolve;
			const listener = jest.fn();

			i18n = new I18n({resources: [({onLoad}) => (resolve = onLoad)], sync: false});
			i18n.subscribe(listener);
			i18n.setContext('en-US');
			i18n.load();
			i18n.unload();

			resolve();
			await flush();

			expect(listener).not.toHaveBeenCalled();
			expect(i18n.getSnapshot().loaded).toBe(false);
		});
	});

	describe('languagechange event', () => {
		const {LANG} = process.env;

		// ilib detects the nodejs platform in unit tests, which uses the environment for the locale
		const changeSystemLocale = (locale) => {
			process.env.LANG = locale;
			window.dispatchEvent(new window.Event('languagechange'));
		};

		afterEach(() => {
			if (typeof LANG === 'undefined') {
				delete process.env.LANG;
			} else {
				process.env.LANG = LANG;
			}
		});

		test('should update to the new locale of the system', () => {
			const listener = jest.fn();
			i18n = new I18n({sync: true});
			i18n.setContext('en-US');
			i18n.load();
			i18n.subscribe(listener);

			changeSystemLocale('ar-SA');

			expect(ilib.getLocale()).toBe('ar-SA');
			expect(listener).toHaveBeenCalledTimes(1);
			expect(i18n.getSnapshot()).toEqual(expect.objectContaining({locale: 'ar-SA', rtl: true}));
		});

		test('should be ignored after being unloaded', () => {
			i18n = new I18n({sync: true});
			i18n.setContext('en-US');
			i18n.load();
			i18n.unload();
			// called by the event listener, even when the resulting update would be ignored
			i18n.updateLocale = jest.fn();

			changeSystemLocale('ar-SA');

			expect(i18n.updateLocale).not.toHaveBeenCalled();
			expect(i18n.getSnapshot().locale).toBe('en-US');
		});
	});
});
