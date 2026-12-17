/** 以遮挡查询得知网格上一帧是否有像素入镜（结果滞后一两帧）。 */
export class VisibilityProbe {
  constructor(renderer, mesh) {
    this.gl = renderer.getContext();
    this.query = this.gl.createQuery();
    this.state = 'idle';
    this.result = true;
    mesh.onBeforeRender = () => this.begin();
    mesh.onAfterRender = () => this.end();
  }

  begin() {
    if (this.state !== 'idle') return;
    this.gl.beginQuery(this.gl.ANY_SAMPLES_PASSED, this.query);
    this.state = 'active';
  }
  end() {
    if (this.state !== 'active') return;
    this.gl.endQuery(this.gl.ANY_SAMPLES_PASSED);
    this.state = 'pending';
  }

  get visible() {
    const { gl, query } = this;
    if (this.state === 'pending' && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      this.result = gl.getQueryParameter(query, gl.QUERY_RESULT) > 0;
      this.state = 'idle';
    }
    return this.result;
  }
}