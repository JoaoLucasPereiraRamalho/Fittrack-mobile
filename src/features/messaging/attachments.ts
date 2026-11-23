import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { MAX_UPLOAD_BYTES, type LocalFile } from "@/api/uploads";

/** O que o chat aceita como anexo (a API confere de novo pelo conteúdo). */
export const ATTACHMENT_TYPES = ["image/jpeg", "image/png", "application/pdf"];

export type PickSource = "library" | "camera" | "document";

export type PickResult =
  | { ok: true; file: LocalFile }
  | { ok: false; reason: "cancelled" | "type" | "size" | "permission" };

/** Abre a galeria, a câmera ou os documentos e confere tipo e tamanho antes de enviar. */
export async function pickAttachment(source: PickSource): Promise<PickResult> {
  let file: LocalFile | null = null;
  if (source === "document") {
    const result = await DocumentPicker.getDocumentAsync({
      type: "application/pdf",
      copyToCacheDirectory: true,
    });
    const asset = result.canceled ? null : result.assets[0];
    if (asset) {
      file = {
        uri: asset.uri,
        name: asset.name,
        type: asset.mimeType ?? "application/pdf",
        size: asset.size ?? 0,
      };
    }
  } else {
    if (source === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return { ok: false, reason: "permission" };
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      quality: 0.8,
    };
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? null : result.assets[0];
    if (asset) {
      file = {
        uri: asset.uri,
        name: asset.fileName ?? "foto.jpg",
        type: asset.mimeType ?? "image/jpeg",
        size: asset.fileSize ?? 0,
      };
    }
  }
  if (!file) return { ok: false, reason: "cancelled" };
  if (!ATTACHMENT_TYPES.includes(file.type)) return { ok: false, reason: "type" };
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES)
    return { ok: false, reason: "size" };
  return { ok: true, file };
}
