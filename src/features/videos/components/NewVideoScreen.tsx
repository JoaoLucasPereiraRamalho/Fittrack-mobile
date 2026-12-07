import { useVideoPlayer, VideoView } from "expo-video";
import * as ImagePicker from "expo-image-picker";
import { getInfoAsync } from "expo-file-system/legacy";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { EmptyState, LoadingState } from "@/components/states";
import { Button, Notice, Screen, Text, TextField } from "@/components/ui";
import { minTouchTarget, useTheme } from "@/theme";
import { useExerciseOptions } from "@/features/videos/api/use-exercise-options";
import {
  sendErrorMessage,
  useSendVideo,
  useVideoLimits,
  type VideoToSend,
} from "@/features/videos/api/use-videos";
import { formatDuration } from "@/features/videos/format";

type PickedVideo = Omit<VideoToSend, "exerciseId" | "note">;

/** Escolhe o exercício, grava ou escolhe o vídeo e envia, com progresso e retomada. */
export function NewVideoScreen() {
  const theme = useTheme();
  const exercises = useExerciseOptions();
  const limits = useVideoLimits();
  const sender = useSendVideo();
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const [video, setVideo] = useState<PickedVideo | null>(null);
  const [note, setNote] = useState("");
  const [pickError, setPickError] = useState<string | null>(null);
  const { state } = sender;
  const busy = state.phase === "sending";

  const pick = async (source: "camera" | "library") => {
    setPickError(null);
    if (source === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setPickError("Libere a câmera nas configurações do celular para gravar.");
        return;
      }
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["videos"],
      videoMaxDuration: limits.maxDurationSeconds,
      // No iOS, 720p já comprime bem um vídeo de técnica; o Android usa a câmera do sistema.
      videoQuality: ImagePicker.UIImagePickerControllerQualityType.IFrame1280x720,
    };
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    const info = asset.fileSize ? null : await getInfoAsync(asset.uri);
    const sizeBytes = asset.fileSize ?? (info?.exists ? info.size : 0);
    const durationSeconds = Math.max(1, Math.ceil((asset.duration ?? 0) / 1000));
    if (durationSeconds > limits.maxDurationSeconds) {
      setPickError(`Escolha um vídeo de até ${limits.maxDurationSeconds} segundos.`);
      return;
    }
    if (sizeBytes <= 0 || sizeBytes > limits.maxBytes) {
      setPickError(
        `O vídeo precisa ter até ${Math.floor(limits.maxBytes / 1_048_576)} MB. Grave um trecho mais curto.`,
      );
      return;
    }
    const isMov = asset.mimeType === "video/quicktime" || /\.mov$/i.test(asset.uri);
    setVideo({
      uri: asset.uri,
      sizeBytes,
      durationSeconds,
      contentType: isMov ? "video/quicktime" : "video/mp4",
    });
  };

  if (state.phase === "sent") {
    return (
      <Screen scroll>
        <Notice message="Vídeo enviado! Seu treinador foi avisado." tone="success" />
        <Button
          label="Ver vídeo"
          onPress={() => router.replace(`/videos/${state.videoId}`)}
        />
        <Button
          label="Voltar para Vídeos"
          onPress={() => router.back()}
          variant="secondary"
        />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <Text variant="title">Enviar vídeo</Text>

      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">Exercício</Text>
        {exercises.isPending ? (
          <LoadingState message="Carregando sua ficha" />
        ) : (exercises.data ?? []).length === 0 ? (
          <EmptyState
            description="Os exercícios vêm da sua ficha. Abra Treinos com internet para baixá-la."
            title="Nenhuma ficha no aparelho"
          />
        ) : (
          <View accessibilityRole="radiogroup" style={{ gap: theme.spacing.xs }}>
            {(exercises.data ?? []).map((exercise) => {
              const selected = exercise.id === exerciseId;
              return (
                <Pressable
                  accessibilityLabel={exercise.name}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected, disabled: busy }}
                  disabled={busy}
                  key={exercise.id}
                  onPress={() => setExerciseId(exercise.id)}
                  style={{
                    minHeight: minTouchTarget,
                    justifyContent: "center",
                    paddingHorizontal: theme.spacing.md,
                    borderRadius: theme.radii.md,
                    borderWidth: selected ? 2 : 1,
                    borderColor: selected ? theme.colors.primary : theme.colors.border,
                    backgroundColor: selected
                      ? theme.colors.primarySoft
                      : theme.colors.surface,
                  }}
                >
                  <Text>{exercise.name}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">Vídeo</Text>
        <Text tone="textMuted">
          Até {limits.maxDurationSeconds} segundos. Filme de lado, com o corpo inteiro
          no quadro.
        </Text>
        {video ? (
          <>
            <VideoPreview uri={video.uri} />
            <Text tone="textMuted">
              Duração: {formatDuration(video.durationSeconds)}
            </Text>
          </>
        ) : null}
        <Button
          disabled={busy}
          label={video ? "Gravar de novo" : "Gravar vídeo"}
          onPress={() => void pick("camera")}
          variant="secondary"
        />
        <Button
          disabled={busy}
          label="Escolher da galeria"
          onPress={() => void pick("library")}
          variant="secondary"
        />
        {pickError ? <Notice message={pickError} tone="error" /> : null}
      </View>

      <TextField
        editable={!busy}
        label="Observação (opcional)"
        maxLength={500}
        multiline
        onChangeText={setNote}
        placeholder="Ex.: senti o joelho na descida"
        value={note}
      />

      {state.phase === "sending" ? (
        <View
          accessibilityLabel={`Enviando vídeo, ${state.progress}%`}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: state.progress }}
          style={{ gap: theme.spacing.xs }}
        >
          <Text>Enviando… {state.progress}%</Text>
          <View
            style={{
              height: 8,
              borderRadius: theme.radii.pill,
              backgroundColor: theme.colors.soft,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: `${state.progress}%`,
                height: "100%",
                backgroundColor: theme.colors.primary,
              }}
            />
          </View>
        </View>
      ) : null}

      {state.phase === "failed" ? (
        <View style={{ gap: theme.spacing.sm }}>
          <Notice message={sendErrorMessage(state.error)} tone="error" />
          {state.canResume ? (
            <>
              <Button label="Continuar envio" onPress={() => void sender.retry()} />
              <Button
                label="Cancelar envio"
                onPress={() => void sender.discard()}
                variant="secondary"
              />
            </>
          ) : null}
        </View>
      ) : null}

      {state.phase === "idle" || (state.phase === "failed" && !state.canResume) ? (
        <Button
          disabled={!exerciseId || !video}
          label="Enviar para o treinador"
          onPress={() => {
            if (exerciseId && video) void sender.send({ ...video, exerciseId, note });
          }}
        />
      ) : null}
    </Screen>
  );
}

function VideoPreview({ uri }: { uri: string }) {
  const theme = useTheme();
  const player = useVideoPlayer(uri, (instance) => {
    instance.muted = true;
  });
  return (
    <VideoView
      accessibilityLabel="Prévia do vídeo escolhido"
      contentFit="contain"
      nativeControls
      player={player}
      style={{
        width: "100%",
        aspectRatio: 9 / 16,
        maxHeight: 360,
        borderRadius: theme.radii.lg,
        backgroundColor: theme.colors.ink,
      }}
    />
  );
}
