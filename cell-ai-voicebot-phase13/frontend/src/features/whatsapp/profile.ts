import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminWhatsappApi } from '@/services/api/admin-whatsapp';
import { whatsappApi, type BusinessProfilePatch } from '@/services/api/whatsapp';

import { whatsappKeys } from './keys';

const profileKey = (channelId: string, admin: boolean) =>
  admin ? whatsappKeys.adminProfile(channelId) : whatsappKeys.profile(channelId);

/** The number's WhatsApp business profile (what customers see); `admin`: superadmin routes. */
export const useBusinessProfile = (channelId: string | null, admin = false) =>
  useQuery({
    queryKey: profileKey(channelId ?? '', admin),
    queryFn: channelId
      ? () => (admin ? adminWhatsappApi.profile(channelId) : whatsappApi.profile(channelId))
      : skipToken,
    meta: { silent: true },
  });

export const useUpdateBusinessProfile = (channelId: string, admin = false) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: BusinessProfilePatch) =>
      admin
        ? adminWhatsappApi.updateProfile(channelId, patch)
        : whatsappApi.updateProfile(channelId, patch),
    meta: { silent: true },
    onSuccess: (profile) => {
      client.setQueryData(profileKey(channelId, admin), profile);
    },
  });
};

export const useUploadProfilePhoto = (channelId: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => whatsappApi.uploadProfilePhoto(channelId, file),
    meta: { silent: true },
    onSuccess: (profile) => {
      client.setQueryData(whatsappKeys.profile(channelId), profile);
    },
  });
};
