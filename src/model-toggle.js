// Load once, then change visibility without rebuilding the scene or losing camera/progress.
export function createModelToggle({ load, onVisibility, onLoading = () => {}, onError = () => {} }) {
  let model = null;
  let visible = false;
  let pending = null;
  return function toggle() {
    if (pending) return pending;
    if (model) {
      visible = !visible;
      onVisibility(model, visible);
      return Promise.resolve({ok:true, visible});
    }
    onLoading(true);
    pending = Promise.resolve().then(load).then(result => {
      model = result;
      visible = true;
      onVisibility(model, visible);
      return {ok:true, visible};
    }).catch(error => {
      onError(error);
      return {ok:false, visible:false};
    }).finally(() => { pending = null; onLoading(false); });
    return pending;
  };
}
