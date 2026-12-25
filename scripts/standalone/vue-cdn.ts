import { createHash } from 'node:crypto';
import type { demoCopy } from './copy.js';

/** Start the next mirror after a stalled connection. Explicit failures advance immediately. */
const MIRROR_WAIT_MS = 3500;
/** The same compiler-enabled Vue distribution is published by all three providers. */
const VUE_FILE = 'vue.global.prod.js';

/**
 * Pin each CDN to the exact Vue package used for the offline export.
 * Boundary: no network at export time. Each mirror must serve bytes identical to the local dependency.
 * @param version Installed Vue version. Floating release tags would break the integrity guarantee.
 * @param vue Production distribution bytes. A different build would reject all three mirrors.
 * @returns Ordered script URLs and their shared integrity attribute.
 */
export function vueSources(version: string, vue: string) {
    if (!/^\d+\.\d+\.\d+$/.test(version) || !vue)
        throw new Error('Expected an exact Vue release and its browser distribution');
    return {
        urls: [
            `https://cdnjs.cloudflare.com/ajax/libs/vue/${version}/${VUE_FILE}`,
            `https://cdn.jsdelivr.net/npm/vue@${version}/dist/${VUE_FILE}`,
            `https://unpkg.com/vue@${version}/dist/${VUE_FILE}`,
        ],
        integrity: 'sha384-' + createHash('sha384').update(vue).digest('base64'),
    };
}

/**
 * Start the gallery once, even if an earlier CDN responds after a timeout.
 * Boundary: the signed-off script URLs and integrity come from the exporter. Never send the
 * local filename or credentials to the CDN. The timeout only advances the mirror sequence.
 * @param sources Pinned URLs and hash. Missing mirrors leave the retry affordance visible.
 * @param app Trusted inline application body, executed only after Vue loads.
 * @param copy Localized loading and recovery labels. Missing strings leave the status unclear.
 * @returns Inline loader markup inserted below the stamped gallery.
 */
export function cdnGallery(sources: ReturnType<typeof vueSources>, app: string, copy: ReturnType<typeof demoCopy>): string {
    return `<style>
.vue-status { margin:12vh auto; padding:0 5vw; text-align:center; color:var(--cii-print-muted) }
.vue-status button { margin:16px auto; padding:10px 20px; border-radius:24px;
  background:var(--cii-print-text); color:var(--cii-print-inverse) }
.vue-status button[hidden] { display:none }
</style>
<div class="vue-status" role="status"><span>${copy.loading}</span><button hidden>${copy.retry}</button></div>
<script>
(() => {
    const { urls, integrity } = ${JSON.stringify(sources)};
    const status = document.querySelector('.vue-status');
    const retry = status.querySelector('button');
    const mount = (Vue) => {${app}};
    let started = false;
    retry.onclick = () => location.reload();
    function load(index) {
        if (started) return;
        if (!urls[index]) {
            status.querySelector('span').textContent = window.gallery.cdnFailure;
            retry.hidden = false;
            return;
        }
        const script = document.createElement('script');
        const timer = setTimeout(next, ${MIRROR_WAIT_MS});
        function next() {
            clearTimeout(timer);
            script.onerror = null;
            load(index + 1);
        }
        script.crossOrigin = 'anonymous';
        script.referrerPolicy = 'no-referrer';
        script.integrity = integrity;
        script.onload = () => {
            clearTimeout(timer);
            if (started) return;
            started = true;
            status.remove();
            mount(window.Vue);
        };
        script.onerror = next;
        script.src = urls[index];
        document.head.append(script);
    }
    load(0);
})();
</script>`;
}
