import { useRouter } from 'expo-router';
import { ArrowLeft, Bike, Plus, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Screen } from '@/components/layout/Screen';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, IconButton, Input, ProgressBar, SectionHeader, Sheet, Skeleton, Text, toast } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

/** Development-only gallery of every primitive in light + dark. Reachable from Profile in __DEV__. */
export default function DesignSystemScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [text, setText] = useState('');

  return (
    <Screen title="Design system" subtitle="MotoCare" headerLeft={<IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} tone="plain" />}>
      <SectionHeader title="Typography" />
      <Card style={{ gap: 6 }}>
        <Text variant="numericLarge">128 450 km</Text>
        <Text variant="title">Title 24</Text>
        <Text variant="heading">Heading 18</Text>
        <Text variant="body">Body 15 — Vidange moteur à effectuer dans 320 km.</Text>
        <Text variant="caption" tone="secondary">Caption 13 secondary</Text>
        <Text variant="overline" tone="accent">Overline</Text>
      </Card>

      <View style={{ height: spacing.xxl }} />
      <SectionHeader title="Colour" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {colors.chart.map((c) => (
          <View key={c} style={{ width: 44, height: 44, borderRadius: radius.sm, backgroundColor: c }} />
        ))}
      </View>

      <View style={{ height: spacing.xxl }} />
      <SectionHeader title="Buttons" />
      <View style={{ gap: spacing.md }}>
        <Button label="Primary" icon={Plus} onPress={() => toast.success('Moto ajoutée')} />
        <Button label="Secondary" variant="secondary" onPress={() => toast.info('Information')} />
        <Button label="Ghost" variant="ghost" onPress={() => toast.error('Échec de l’enregistrement')} />
        <Button label="Delete" variant="danger" icon={Trash2} onPress={() => setConfirm(true)} />
        <Button label="Loading" loading onPress={() => undefined} />
        <Button label="Disabled" disabled onPress={() => undefined} />
      </View>

      <View style={{ height: spacing.xxl }} />
      <SectionHeader title="Badges & progress" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md }}>
        <Badge label="À venir" tone="info" />
        <Badge label="En retard" tone="danger" />
        <Badge label="Terminé" tone="success" />
        <Badge label="Bientôt" tone="warning" />
        <Badge label="Yamaha" tone="accent" />
        <Badge label="Neutre" />
      </View>
      <ProgressBar value={0.68} />

      <View style={{ height: spacing.xxl }} />
      <SectionHeader title="Form" />
      <View style={{ gap: spacing.md }}>
        <Input label="Kilométrage" value={text} onChangeText={setText} keyboardType="numeric" suffix="km" placeholder="12 400" hint="Relevé du compteur" />
        <Input label="Immatriculation" error="Champ obligatoire" placeholder="12345-A-6" />
        <Button label="Open sheet" variant="secondary" onPress={() => setSheet(true)} />
      </View>

      <View style={{ height: spacing.xxl }} />
      <SectionHeader title="Loading skeleton" />
      <Card style={{ gap: spacing.md }}>
        <Skeleton width="60%" height={20} />
        <Skeleton height={14} />
        <Skeleton width="80%" height={14} />
      </Card>

      <View style={{ height: spacing.xxl }} />
      <SectionHeader title="Empty & error" />
      <Card>
        <EmptyState title="Aucune moto" body="Ajoutez votre première moto pour suivre son entretien." action={{ label: 'Ajouter une moto', icon: Bike, onPress: () => toast.info('Disponible en phase 3') }} />
      </Card>
      <View style={{ height: spacing.lg }} />
      <Card>
        <ErrorState title="Une erreur est survenue" body="Impossible de charger les données." retryLabel="Réessayer" onRetry={() => toast.success('Rechargé')} />
      </Card>

      <Sheet visible={sheet} onClose={() => setSheet(false)} title="Bottom sheet" closeLabel="Fermer">
        <Text tone="secondary" style={{ marginBottom: spacing.lg }}>Used for pickers and quick forms.</Text>
        <Button label="Done" fullWidth onPress={() => setSheet(false)} />
      </Sheet>
      <ConfirmDialog visible={confirm} destructive title="Supprimer cette moto ?" message="Cette action est irréversible." confirmLabel="Supprimer" cancelLabel="Annuler" onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); toast.success('Supprimée'); }} />
    </Screen>
  );
}
