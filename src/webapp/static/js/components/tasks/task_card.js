// Task Card - Handles view/edit mode switching for a single task
function taskCard(initialTask) {
    return {
        task: initialTask,
        mode: 'view',
        expanded: false,
        formData: {},
        errors: {},
        saving: false,

        edit() {
            this.formData = {
                title: this.task.title,
                description: this.task.description,
                status: this.task.status,
                active: this.task.active
            };
            this.mode = 'edit';
            this.expanded = true;
        },

        toggleExpand() {
            this.expanded = !this.expanded;
        },

        validate() {
            this.errors = {};

            if (!this.formData.title || this.formData.title.trim() === '') {
                this.errors.title = 'Title is required';
                return false;
            }

            if (this.formData.title.length > 200) {
                this.errors.title = 'Title must be 200 characters or less';
                return false;
            }

            return true;
        },

        async save() {
            if (!this.validate()) {
                return;
            }

            this.saving = true;
            let updatedTask = null;
            let partialFailure = false;

            try {
                updatedTask = await api.patch(`/api/tasks/${this.task.id}`, {
                    title: this.formData.title,
                    description: this.formData.description
                });
            } catch (err) {
                console.error('Error saving task fields:', err);
                this.errors.general = 'Error saving task: ' + err.message;
                this.saving = false;
                return;
            }

            if (this.formData.status !== this.task.status) {
                try {
                    updatedTask = await api.patch(`/api/tasks/${this.task.id}/status`, {
                        status: this.formData.status
                    });
                } catch (err) {
                    console.error('Error updating task status:', err);
                    this.errors.general = 'Task fields saved, but status could not be updated: ' + err.message;
                    partialFailure = true;
                }
            }

            if (!partialFailure && this.formData.active !== this.task.active) {
                const activeEndpoint = this.formData.active
                    ? `/api/tasks/${this.task.id}/activate`
                    : `/api/tasks/${this.task.id}/deactivate`;
                try {
                    updatedTask = await api.patch(activeEndpoint);
                } catch (err) {
                    console.error('Error updating task active state:', err);
                    this.errors.general = 'Task fields saved, but active status could not be updated: ' + err.message;
                    partialFailure = true;
                }
            }

            if (partialFailure) {
                try {
                    updatedTask = await api.get(`/api/tasks/${this.task.id}`);
                } catch (err) {
                    console.error('Error reloading task after partial failure:', err);
                }
            }

            if (updatedTask) {
                this.task = updatedTask;
                this.$dispatch('task-updated', updatedTask);
            }

            if (!partialFailure) {
                this.mode = 'view';
            }

            this.saving = false;
        },

        cancelEdit() {
            this.formData = {};
            this.errors = {};
            this.mode = 'view';
        },

        async completeTask() {
            try {
                const updatedTask = await api.patch(`/api/tasks/${this.task.id}/complete`);
                this.task = updatedTask;
                this.$dispatch('task-updated', updatedTask);
            } catch (err) {
                console.error('Error completing task:', err);
                ui.toast('Error completing task: ' + err.message, { type: 'danger' });
            }
        },

        async uncompleteTask() {
            try {
                const updatedTask = await api.patch(`/api/tasks/${this.task.id}/uncomplete`);
                this.task = updatedTask;
                this.$dispatch('task-updated', updatedTask);
            } catch (err) {
                console.error('Error uncompleting task:', err);
                ui.toast('Error uncompleting task: ' + err.message, { type: 'danger' });
            }
        },

        async activateTask() {
            try {
                const updatedTask = await api.patch(`/api/tasks/${this.task.id}/activate`);
                this.task = updatedTask;
                this.$dispatch('task-updated', updatedTask);
            } catch (err) {
                console.error('Error activating task:', err);
                ui.toast('Error activating task: ' + err.message, { type: 'danger' });
            }
        },

        async deleteTask() {
            if (!(await ui.confirm({
                title: 'Delete task',
                message: 'Are you sure you want to delete this task? This action cannot be undone.',
                confirmLabel: 'Delete',
                danger: true
            }))) {
                return;
            }

            try {
                await api.delete(`/api/tasks/${this.task.id}`);
                this.$dispatch('task-deleted', { taskId: this.task.id });
            } catch (err) {
                console.error('Error deleting task:', err);
                ui.toast('Error deleting task: ' + err.message, { type: 'danger' });
            }
        },

        getStatusColor() {
            const statusColors = {
                'open': 'status-open',
                'waiting': 'status-waiting',
                'deferred': 'status-deferred',
                'declined': 'status-declined',
                'stale': 'status-stale'
            };
            return statusColors[this.task.status] || 'status-stale';
        },

        getStatusTagClass() {
            const statusClasses = {
                'open': 'tag-success',
                'waiting': 'tag-warning',
                'deferred': 'tag-info',
                'declined': 'tag-danger',
                'stale': 'tag-grey'
            };
            return statusClasses[this.task.status] || 'tag-grey';
        },

        formatDate(dateString) {
            if (!dateString) return '';
            const date = new Date(dateString);
            return date.toLocaleString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
        }
    };
}