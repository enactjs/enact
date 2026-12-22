import PackedBuffer from '../packedbuffer';

describe('PackedBuffer', () => {
	describe('#getLongs', () => {
		test('should read signed 32-bit integers in big-endian order', () => {
			const packed = new PackedBuffer([0x00, 0x00, 0x01, 0x02, 0xff, 0xff, 0xff, 0xfe]);

			const expected = [258, -2];
			const actual = packed.getLongs(2);

			expect(actual).toEqual(expected);
		});

		test('should only return the complete integers available in the buffer', () => {
			const packed = new PackedBuffer([0x00, 0x00, 0x00, 0x01, 0x00, 0x00]);

			const expected = [1];
			const actual = packed.getLongs(3);

			expect(actual).toEqual(expected);
		});
	});

	describe('#getLong', () => {
		test('should return `undefined` when there are not enough bytes left', () => {
			const packed = new PackedBuffer([0x00, 0x00, 0x01]);

			expect(packed.getLong()).toBeUndefined();
		});
	});

	describe('#getBytes', () => {
		test('should read signed bytes', () => {
			const packed = new PackedBuffer([0x01, 0x7f, 0x80, 0xff]);

			const expected = [1, 127, -128, -1];
			const actual = packed.getBytes(4);

			expect(actual).toEqual(expected);
		});
	});

	describe('#getByte', () => {
		test('should return `undefined` when the buffer is exhausted', () => {
			const packed = new PackedBuffer([0x05]);

			expect(packed.getByte()).toBe(5);
			expect(packed.getByte()).toBeUndefined();
		});
	});

	describe('#getUnsignedBytes', () => {
		test('should read unsigned bytes up to the end of the buffer', () => {
			const packed = new PackedBuffer([0x01, 0x80, 0xff]);

			const expected = [1, 128, 255];
			const actual = packed.getUnsignedBytes(10);

			expect(actual).toEqual(expected);
		});
	});

	test('should advance through the buffer when reading consecutive fields', () => {
		// "TZ", 2 reserved bytes, a long, and a byte
		const packed = new PackedBuffer([0x54, 0x5a, 0xaa, 0xaa, 0x00, 0x00, 0x00, 0x0a, 0x03]);

		expect(packed.getString(2)).toBe('TZ');
		packed.skip(2);
		expect(packed.getLong()).toBe(10);
		expect(packed.getByte()).toBe(3);
	});
});
