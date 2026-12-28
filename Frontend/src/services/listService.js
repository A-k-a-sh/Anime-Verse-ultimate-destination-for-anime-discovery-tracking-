import api from './api';

export const listService = {
  getPublicLists: async (params = {}) => {
    const response = await api.get('/lists', { params });
    return response.data;
  },

  getMyLists: async () => {
    const response = await api.get('/lists/mine');
    return response.data;
  },

  getList: async (idOrSlug) => {
    const response = await api.get(`/lists/${idOrSlug}`);
    return response.data;
  },

  createList: async (payload) => {
    const response = await api.post('/lists', payload);
    return response.data;
  },

  updateList: async (id, payload) => {
    const response = await api.put(`/lists/${id}`, payload);
    return response.data;
  },

  deleteList: async (id) => {
    const response = await api.delete(`/lists/${id}`);
    return response.data;
  },

  addItem: async (id, item) => {
    const response = await api.post(`/lists/${id}/items`, item);
    return response.data;
  },

  removeItem: async (id, malId, isManga) => {
    const params = isManga !== undefined ? { isManga } : undefined;
    const response = await api.delete(`/lists/${id}/items/${malId}`, { params });
    return response.data;
  },

  toggleLike: async (id) => {
    const response = await api.post(`/lists/${id}/like`);
    return response.data;
  },
};

export default listService;
