<script>
	import katex from 'katex';
	// BFH: Stylesheet aus dem npm Paket statt von jsDelivr
	import 'katex/dist/katex.min.css';

	export let math;
	export let displayMode = false;
	export let style;

	const options = {
		displayMode,
		throwOnError: false,
		style
	};

	$: katexString = katex.renderToString(math, options);
</script>


{@html katexString}
