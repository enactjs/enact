/**
 * Placeholder images for samples and tests.
 *
 * @module ui/internal/svg
 * @private
 */

/**
 * Builds a placeholder image as an SVG data URI. Nothing is requested from the network.
 *
 * Colors are hex values without `#`.
 *
 * @function
 * @param {Number} width       Image width in pixels
 * @param {Number} height      Image height in pixels
 * @param {String} bgColor     Background color, without `#`
 * @param {String} textColor   Text color, without `#`
 * @param {String} customText  Label drawn in the center
 *
 * @returns {String} SVG data URI
 * @memberof ui/internal/svg
 * @private
 */
const svgGenerator = (width, height, bgColor, textColor, customText) => (
	`data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${width} ${height}' width='${width}' height='${height}'%3E` +
	`%3Crect width='${width}' height='${height}' fill='%23${bgColor}'%3E%3C/rect%3E` +
	`%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' font-size='36px' fill='%23${textColor}'%3E${customText}%3C/text%3E%3C/svg%3E`
);

export {
	svgGenerator
};
