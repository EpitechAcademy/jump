<!--
  The bob of a duck on water: the one loop he runs while he is there, in the
  header and while he asks for feedback. Asked for less motion, he is still.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();
</script>

<div class="bob">{@render children()}</div>

<style>
  @media (prefers-reduced-motion: no-preference) {
    .bob {
      animation: mascot-bob 2.3s ease-in-out infinite;
      transform-origin: 50% 85%;
    }
  }

  @keyframes mascot-bob {
    0%,
    100% {
      transform: translateY(0) rotate(-3deg);
    }
    50% {
      transform: translateY(-3px) rotate(3deg);
    }
  }
</style>
