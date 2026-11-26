const CACHE_PREFIX = 'onnx-model-cache';
const CACHE_NAME = `${CACHE_PREFIX}-v2`;

async function fetchModelChunks(chunkUrls) {
	await clearOldCaches();

	let hasCache = false;
	const cache = await caches.open(CACHE_NAME);
	const cachedResponses = await Promise.all(chunkUrls.map((url) => cache.match(url)));

	// BFH: höchstens 4 Teile gleichzeitig laden statt alle 63 auf einmal. Das schont den Upload des Servers
	// und den Arbeitsspeicher im Browser, die Reihenfolge der Teile bleibt erhalten.
	const loadChunk = async (url, index) => {
		if (cachedResponses[index]) {
			hasCache = true;
			return cachedResponses[index].arrayBuffer();
		}
		const response = await fetch(url);
		if (!response.ok) throw new Error(`Failed to fetch ${url}`);
		// Ist der Speicher des Browsers voll (privates Fenster, wenig Platz), läuft es ohne Cache weiter
		cache.put(url, response.clone()).catch(() => {});
		return response.arrayBuffer();
	};
	const modelBuffersInOrder = new Array(chunkUrls.length);
	let next = 0;
	const worker = async () => {
		while (next < chunkUrls.length) {
			const index = next++;
			modelBuffersInOrder[index] = await loadChunk(chunkUrls[index], index);
		}
	};
	const fetchPromises = Array.from({ length: Math.min(4, chunkUrls.length) }, worker);

	await Promise.all(fetchPromises);
	return { hasCache, modelBuffers: modelBuffersInOrder };
}

export async function fetchAndMergeChunks(urls) {
	const { hasCache, modelBuffers: chunks } = await fetchModelChunks(urls);
	const totalSize = chunks.reduce((acc, chunk) => acc + chunk.byteLength, 0);
	const mergedArray = new Uint8Array(totalSize);
	let offset = 0;
	for (let i = 0; i < chunks.length; i++) {
		mergedArray.set(new Uint8Array(chunks[i]), offset);
		offset += chunks[i].byteLength;
		chunks[i] = null; // BFH: Teil sofort freigeben, damit nicht alles doppelt im Speicher liegt
	}
	return { hasCache, mergedArray };
}

async function clearOldCaches() {
	const cacheNames = await caches.keys();
	await Promise.all(
		cacheNames.map((name) => {
			if (name !== CACHE_NAME && name.includes(CACHE_PREFIX)) {
				console.log(`Deleting old cache: ${name}`);
				return caches.delete(name);
			}
		})
	);
}
