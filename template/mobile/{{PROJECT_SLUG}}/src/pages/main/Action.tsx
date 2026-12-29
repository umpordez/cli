import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useTranslation } from 'react-i18next';
import ItemForm from '@/components/ItemForm';
import { Screen } from '@/components/ui';
import type { MainTabsParamList } from '@/routes/types';
import { noteHappyMoment } from '@/services/review-prompt';

type Props = BottomTabScreenProps<MainTabsParamList, 'Action'>;

export default function ActionScreen({ navigation }: Props) {
    const { t } = useTranslation();

    function handleSaved() {
        noteHappyMoment();
        navigation.navigate('Home');
    }

    return (
        <Screen title={t('action.title')} subtitle={t('action.body')}>
            <ItemForm cta={t('action.cta')} onSaved={handleSaved} />
        </Screen>
    );
}
