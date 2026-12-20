import { computed, effect, signal, Text, View } from "nsh";
import { Clipboard } from "nsh";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Heart, Leaf, Icon } from "@/lib/ui/icons";
import { colors } from "@/lib/ui/theme";
import type { ImportProgress, ImportReport } from "../../application/import";
import type { HomeTab } from "../../application/dto";
import { extractSymbolCodes } from "../../domain/symbol-code";
import { importPool, pool } from "../state/store";
import { nameOf } from "../state/selectors";
import { ARMED, DOWN } from "../palette";

/** 结果列表的一行：三类各占一列标签，同一类的后续条目只占内容列。 */
interface ReportRow {
  key: string;
  kind: "ok" | "plain" | "fail";
  label: string;
  code: string;
  text: string;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function labelOf(code: string): string {
  const name = nameOf(code);
  return name === code ? code : `${code} ${name}`;
}

function rowsOf(report: ImportReport): ReportRow[] {
  const rows: ReportRow[] = [];
  report.added.forEach((entry, index) => {
    rows.push({
      key: `added-${entry.code}`,
      kind: "ok",
      label: index === 0 ? `加入 ${report.added.length}` : "",
      code: entry.code,
      text: entry.name === entry.code ? entry.code : `${entry.code} ${entry.name}`
    });
  });
  report.existing.forEach((entry, index) => {
    rows.push({
      key: `existing-${entry.code}`,
      kind: "plain",
      label: index === 0 ? `已在池子里 ${report.existing.length}` : "",
      code: entry.code,
      text: labelOf(entry.code),
    });
  });
  report.failed.forEach((failure, index) => {
    rows.push({
      key: `failed-${failure.code}`,
      kind: "fail",
      label: index === 0 ? `没取到日线 ${report.failed.length}` : "",
      code: failure.code,
      text: labelOf(failure.code),
    });
  });
  return rows;
}

/**
 * 导入池子的唯一入口：粘贴或输入代码，一次进池子。
 *
 * 标题行一个「粘贴」按钮；底部整宽「导入 N 只」；结果按 加入 / 已在池子里 /
 * 没取到日线 三类各占一行，失败行给「重试」；底部两个去处显示两张屏各自的只数。
 */
export function ImportSymbols(props: {
  open: () => boolean;
  onGo: (tab: HomeTab) => void;
}) {
  const draft = signal("");
  const busy = signal(false);
  const progress = signal<ImportProgress | null>(null);
  const report = signal<ImportReport | null>(null);

  const codes = () => extractSymbolCodes(draft());
  const ready = () => !busy() && codes().length > 0;
  const rows = computed<ReportRow[]>(() => {
    const current = report();
    return current === null ? [] : rowsOf(current);
  });

  // 关掉 sheet 就清空，下次打开是干净的输入框。
  effect(() => {
    if (props.open()) return;
    draft.set("");
    report.set(null);
    progress.set(null);
  });

  async function paste() {
    try {
      const text = await Clipboard.readText();
      if (text === "") return;
      draft.set(draft() === "" ? text : `${draft()}\n${text}`);
    } catch {
      // 读不到剪贴板（用户拒绝或平台不支持）：让用户自己输入
    }
  }

  async function submit() {
    if (!ready()) return;
    const total = codes().length;
    busy.set(true);
    report.set(null);
    progress.set({ done: 0, total });
    try {
      const result = await importPool(draft(), (value) => progress.set(value));
      report.set(result);
      draft.set("");
    } catch (error) {
      report.set({
        added: [],
        existing: [],
        failed: [{ code: "—", reason: messageOf(error) }],
      });
    } finally {
      busy.set(false);
      progress.set(null);
    }
  }

  async function retry(code: string) {
    if (busy()) return;
    busy.set(true);
    progress.set({ done: 0, total: 1 });
    try {
      const result = await importPool(code, (value) => progress.set(value));
      const current = report();
      if (current === null) {
        report.set(result);
        return;
      }
      const added = [...current.added];
      for (const entry of result.added) {
        if (!added.some((known) => known.code === entry.code)) added.push(entry);
      }
      const failed = current.failed.filter((item) => item.code !== code);
      for (const item of result.failed) failed.push(item);
      report.set({ added, existing: current.existing, failed });
    } catch (error) {
      const current = report();
      if (current !== null) {
        report.set({
          added: current.added,
          existing: current.existing,
          failed: [
            ...current.failed.filter((item) => item.code !== code),
            { code, reason: messageOf(error) },
          ],
        });
      }
    } finally {
      busy.set(false);
      progress.set(null);
    }
  }

  return (
    <View class="gap-3">
      <View class="flex-row items-center gap-2">
        <Text class="text-base font-semibold text-foreground" style={{ flexGrow: 1 }}>
          添加代码
        </Text>
        <Button variant="outline" size="sm" onPress={() => void paste()} accessibilityLabel="粘贴剪贴板">
          粘贴
        </Button>
      </View>

      <If
        when={report() === null}
        else={
          <View class="gap-3">
            <View style={{ gap: 11, paddingTop: 2 }}>
              <Each of={rows()} key={(row: ReportRow) => row.key}>
                {(row) => (
                  <View class="flex-row items-center" style={{ gap: 4, minHeight: 22 }}>
                    <Text
                      class="text-xs font-semibold"
                      style={{
                        width: 86,
                        color:
                          row().kind === "ok"
                            ? DOWN
                            : row().kind === "fail"
                              ? ARMED
                              : colors.mutedForeground,
                        numberOfLines: 1,
                      }}
                    >
                      {row().label}
                    </Text>
                    <Text class="text-sm text-foreground" style={{ flexGrow: 1, flexShrink: 1 }}>
                      {row().text}
                    </Text>
                    <If when={row().kind === "fail"}>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy()}
                        onPress={() => void retry(row().code)}
                        accessibilityLabel={`重试 ${row().code}`}
                      >
                        重试
                      </Button>
                    </If>
                  </View>
                )}
              </Each>
            </View>

            <View class="flex-row items-center gap-2">
              <Button
                variant="secondary"
                icon={Heart}
                style={{ flexGrow: 1 }}
                onPress={() => props.onGo("watch")}
              >
                {`自选 ${pool().length}`}
              </Button>
              <Button
                variant="secondary"
                icon={Leaf}
                style={{ flexGrow: 1 }}
                onPress={() => props.onGo("dividend")}
              >
                {`季 K 买点 ${pool().length}`}
              </Button>
            </View>
          </View>
        }
      >
        <Input
          value={draft()}
          onChange={(event) => draft.set(event.value)}
          onSubmit={() => void submit()}
          placeholder="粘贴代码或一整段列表，例如 601288 农业银行"
          multiline
          grow={4}
          maxLength={6000}
          style={{ minHeight: 96 }}
          // 不设 keyboardType：安卓上数字键盘（numbers-and-punctuation）会过滤掉非数字字符，
          // 粘一整段 markdown 进去只剩一串数字。这里要的就是随便什么文本。
          keyboardType="default"
          autoCapitalize="none"
          autoCorrect={false}
        />

        <If when={busy() && progress() !== null}>
          <Text class="text-xs text-muted-foreground">
            {`正在导入 ${progress()!.done}/${progress()!.total}…`}
          </Text>
        </If>

        <Button
          onPress={() => void submit()}
          busy={busy()}
          disabled={!ready()}
          style={{ width: "100%" }}
        >
          {`导入 ${codes().length} 只`}
        </Button>
      </If>
    </View>
  );
}
