import { useEffect, useRef, useState } from "react";
import { Vibration, View } from "react-native";
import { Button, Text } from "@/components/ui";
import { useTheme } from "@/theme";
import { formatClock, restRemaining } from "@/features/execution/rest";

/**
 * Descanso prescrito depois da série, contado a partir do fim dela. No fim vibra e avisa (em
 * primeiro plano; aviso com o app fechado precisaria de notificação local, fora desta versão).
 */
export function RestTimer({
  lastCompletedAt,
  restSeconds,
}: {
  lastCompletedAt: string;
  restSeconds: number;
}) {
  const theme = useTheme();
  const [extra, setExtra] = useState(0);
  const [skipped, setSkipped] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const remaining = restRemaining(lastCompletedAt, restSeconds + extra, now);
  const notified = useRef<string | null>(null);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [remaining]);

  useEffect(() => {
    if (
      remaining === 0 &&
      skipped !== lastCompletedAt &&
      notified.current !== lastCompletedAt
    ) {
      notified.current = lastCompletedAt;
      Vibration.vibrate(400);
    }
  }, [remaining, skipped, lastCompletedAt]);

  if (skipped === lastCompletedAt) return null;
  if (remaining === 0) {
    return (
      <Text accessibilityLiveRegion="polite" tone="success" variant="label">
        Descanso terminado. Hora da próxima série.
      </Text>
    );
  }
  return (
    <View
      style={{
        gap: theme.spacing.sm,
        padding: theme.spacing.lg,
        borderRadius: theme.radii.lg,
        backgroundColor: theme.colors.primarySoft,
        alignItems: "center",
      }}
    >
      <Text tone="textSecondary">Descanso</Text>
      <Text
        accessibilityLabel={`Descanso: faltam ${remaining} segundos`}
        variant="display"
      >
        {formatClock(remaining)}
      </Text>
      <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
        <Button
          label="−15 s"
          onPress={() => setExtra((value) => value - 15)}
          variant="secondary"
        />
        <Button
          label="+15 s"
          onPress={() => setExtra((value) => value + 15)}
          variant="secondary"
        />
        <Button
          label="Pular descanso"
          onPress={() => setSkipped(lastCompletedAt)}
          variant="secondary"
        />
      </View>
    </View>
  );
}
