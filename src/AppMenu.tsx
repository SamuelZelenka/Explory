import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export type MenuAction = {
  id: string;
  label: string;
  detail?: string;
  disabled?: boolean;
  tone?: 'default' | 'primary' | 'danger';
  onPress: () => void;
};

type AppMenuProps = {
  visible: boolean;
  title: string;
  actions: MenuAction[];
  onClose: () => void;
};

export function AppMenu({ visible, title, actions, onClose }: AppMenuProps) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {actions.map((action) => (
              <Pressable
                key={action.id}
                style={[
                  styles.row,
                  action.tone === 'primary' && styles.rowPrimary,
                  action.tone === 'danger' && styles.rowDanger,
                  action.disabled && styles.rowDisabled,
                ]}
                disabled={action.disabled}
                onPress={action.onPress}
              >
                <Text
                  style={[
                    styles.rowLabel,
                    (action.tone === 'primary' || action.tone === 'danger') && styles.rowLabelOnTone,
                  ]}
                >
                  {action.label}
                </Text>
                {action.detail ? (
                  <Text
                    style={[
                      styles.rowDetail,
                      (action.tone === 'primary' || action.tone === 'danger') && styles.rowDetailOnTone,
                    ]}
                  >
                    {action.detail}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </ScrollView>
          <Pressable style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeLabel}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.28)',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '68%',
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
    gap: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#CBD5E1',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: 8,
    paddingBottom: 4,
  },
  row: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  rowPrimary: {
    backgroundColor: '#0F766E',
    borderColor: '#0F766E',
  },
  rowDanger: {
    backgroundColor: '#9A3412',
    borderColor: '#9A3412',
  },
  rowDisabled: {
    opacity: 0.45,
  },
  rowLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  rowLabelOnTone: {
    color: '#F8FAFC',
  },
  rowDetail: {
    marginTop: 4,
    fontSize: 13,
    color: '#475569',
  },
  rowDetailOnTone: {
    color: '#CCFBF1',
  },
  closeButton: {
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  closeLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F766E',
  },
});
