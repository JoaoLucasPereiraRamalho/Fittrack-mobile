import { View } from "react-native";
import { Screen, Text } from "@/components/ui";
import { useTheme } from "@/theme";
import type { LegalDocument } from "@/features/profile/legal/documents";

const formatVersion = (version: string) => version.split("-").reverse().join("/");

/** Texto de um documento legal (aberto pelo cadastro, pelo reaceite e pela Privacidade). */
export function LegalDocumentScreen({ document }: { document: LegalDocument }) {
  const theme = useTheme();
  return (
    <Screen scroll>
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="title">{document.title}</Text>
        <Text tone="textMuted">{`Versão de ${formatVersion(document.version)}`}</Text>
      </View>
      {document.sections.map((section) => (
        <View key={section.heading} style={{ gap: theme.spacing.sm }}>
          <Text variant="subtitle">{section.heading}</Text>
          {section.paragraphs.map((paragraph) => (
            <Text key={paragraph} tone="textSecondary">
              {paragraph}
            </Text>
          ))}
        </View>
      ))}
    </Screen>
  );
}
