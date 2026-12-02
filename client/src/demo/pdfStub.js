// Demo build: previews are pre-rendered PNGs, so pdf.js is not bundled
export const GlobalWorkerOptions = {};
export const getDocument = () => { throw new Error('pdf.js disabled in demo'); };
export default '';
