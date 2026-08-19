import apiService from "./api.service.js";

class SchedulesAPI {
  constructor(api = apiService) {
    this.api = api;
  }

  list() {
    return this.api.get("/api/schedules");
  }

  create(body) {
    return this.api.post("/api/schedules", body);
  }

  update(id, body) {
    return this.api.patch(`/api/schedules/${id}`, body);
  }

  remove(id) {
    return this.api.delete(`/api/schedules/${id}`);
  }

  tick() {
    return this.api.post("/api/schedules/tick", {});
  }
}

export default new SchedulesAPI();
export { SchedulesAPI };
