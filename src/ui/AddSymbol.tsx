import { signal, Text, View } from "nsh";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus } from "@/lib/ui/icons";
import { colors } from "@/lib/ui/theme";
import { addFavorite } from "../lib/store";

/** What an add attempt reports back. */
export interface AddResult {
  ok: boolean;
  code: string;
  reason?: string;
}

/** The code field and its button: adding a symbol is the only way into the app. */
export function AddSymbol(props: {
  onAdded: (code: string) => void;
  label?: string;
  placeholder?: string;
  stack?: boolean;
  /** What the button does; the favourites list unless the screen says otherwise. */
  add?: (input: string) => Promise<AddResult>;
}) {
  const draft = signal("");
  const hint = signal("");
  const busy = signal(false);

  async function submit() {
    if (busy()) return;
    busy.set(true);
    hint.set("");
    const result = await (props.add ?? addFavorite)(draft());
    busy.set(false);
    if (result.ok) {
      draft.set("");
      props.onAdded(result.code);
      return;
    }
    hint.set(result.reason ?? "没能添加这个代码");
  }

  return (
    <View class="gap-1">
      <View class={props.stack ? "gap-2" : "flex-row items-center gap-2"}>
        <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
          <Input
            value={draft()}
            onChange={(event) => draft.set(event.value)}
            onSubmit={() => void submit()}
            placeholder={props.placeholder ?? "股票代码，如 600036"}
            maxLength={12}
            keyboardType="numbers-and-punctuation"
          />
        </View>
        <Button onPress={() => void submit()} icon={Plus} busy={busy()} size={props.stack ? "sm" : "default"} style={{ flexShrink: 0 }}>
          {props.label ?? "收藏"}
        </Button>
      </View>
      <If when={hint() !== ""}>
        <Text class="text-xs" style={{ color: colors.warning }}>
          {hint()}
        </Text>
      </If>
    </View>
  );
}
