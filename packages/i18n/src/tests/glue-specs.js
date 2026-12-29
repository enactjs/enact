describe('glue', () => {
	const load = () => {
		jest.resetModules();
		require('../glue');

		return require('ilib').getLoader();
	};

	afterEach(() => {
		delete global.ILIB_ADDITIONAL_RESOURCES_PATH;
	});

	test('should configure ilib to use the Enact loader', () => {
		const loader = load();
		const {Loader} = require('../Loader');

		expect(loader).toBeInstanceOf(Loader);
		expect(loader.addPaths).toEqual([]);
	});

	test('should register the additional resources path of the app', () => {
		global.ILIB_ADDITIONAL_RESOURCES_PATH = 'extra/resources';

		expect(load().addPaths).toEqual(['extra/resources']);
	});
});
