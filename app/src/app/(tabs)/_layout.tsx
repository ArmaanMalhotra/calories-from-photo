import { View } from 'react-native';

import AppTabs from '@/components/app-tabs';
import { UndoBar } from '@/components/undo-bar';

export default function TabsLayout() {
  return (
    <View style={{ flex: 1 }}>
      <AppTabs />
      <UndoBar />
    </View>
  );
}
