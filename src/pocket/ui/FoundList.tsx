import { createResource, For, Show } from "solid-js";
import { foundList } from "../found";
import { loadChain } from "../live";

export default function FoundList(props: { class?: string }) {
  const [ready] = createResource(loadChain);
  return (
    <Show when={ready() && foundList().length}>
      <ul class={props.class} data-testid="found-list">
        <For each={foundList()}>
          {(f) => (
            <li data-testid={`found-${f.id}`} data-kind={f.kind}>
              <span class="font-bold">{f.name}</span> <span>{f.blurb}</span>
            </li>
          )}
        </For>
      </ul>
    </Show>
  );
}
