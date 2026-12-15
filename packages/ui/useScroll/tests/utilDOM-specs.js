import utilDOM from '../utilDOM';

describe('utilDOM', () => {
	describe('containsDangerously', () => {
		const container = document.createElement('div');
		const child = document.createElement('span');
		const outside = document.createElement('span');
		container.appendChild(child);

		test('should check the node held by a ref', () => {
			const ref = {current: container};

			expect(utilDOM.containsDangerously(ref, child)).toBe(true);
			expect(utilDOM.containsDangerously(ref, outside)).toBe(false);
		});

		test('should check a node passed directly', () => {
			expect(utilDOM.containsDangerously(container, child)).toBe(true);
			expect(utilDOM.containsDangerously(container, outside)).toBe(false);
		});

		test('should not contain a missing target', () => {
			expect(utilDOM.containsDangerously({current: container}, null)).toBe(false);
		});

		test('should not contain anything when the ref has no node', () => {
			expect(utilDOM.containsDangerously({current: null}, child)).toBe(false);
			expect(utilDOM.containsDangerously(null, child)).toBe(false);
		});
	});
});
