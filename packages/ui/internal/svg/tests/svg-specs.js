import {svgGenerator} from '../svg';

describe('svgGenerator', () => {
	test('should build a local svg data uri', () => {
		const expected = 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 100 100\' width=\'100\' height=\'100\'%3E%3Crect width=\'100\' height=\'100\' fill=\'%23dddddd\'%3E%3C/rect%3E%3Ctext x=\'50%25\' y=\'50%25\' dominant-baseline=\'middle\' text-anchor=\'middle\' font-size=\'36px\' fill=\'%23999999\'%3E100x100%3C/text%3E%3C/svg%3E';
		const actual = svgGenerator(100, 100, 'dddddd', '999999', '100x100');

		expect(actual).toBe(expected);
	});
});
